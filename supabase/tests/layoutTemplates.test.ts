import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
const db = new PGlite();
const a = "11111111-1111-4111-8111-111111111111",
  b = "22222222-2222-4222-8222-222222222222";
const va = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  vb = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const oldDate = "2020-01-01T00:00:00.000Z";
const migration = (file: string) =>
  db.exec(
    readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"),
  );
async function asUser(id: string, role = "authenticated") {
  await db.exec(
    `reset role; select set_config('request.jwt.claim.sub','${id}',false); set role ${role};`,
  );
}
beforeAll(async () => {
  await db.exec(`create schema auth; create role authenticated; create role anon;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema public,auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;
 insert into auth.users values ('${a}'),('${b}');`);
  await migration("001_create_layouts.sql");
  await migration("002_add_venue_id_to_layouts.sql");
  await migration("20261221170000_create_venues.sql");
  await db.exec(`insert into venues(id,user_id,name) values ('${va}','${a}','A'),('${vb}','${b}','B');
 insert into layouts(user_id,name,definition,venue_id,created_at,updated_at) values
 ('${a}','A legacy','{"version":1,"width":900,"height":560,"objects":[]}','00000000-0000-0000-0000-000000000000','${oldDate}','${oldDate}'),
 ('${b}','B legacy','{"keep":"unchanged"}','malformed','${oldDate}','${oldDate}'),
 ('${a}','Foreign venue','{}','${vb}','${oldDate}','${oldDate}'),
 ('${a}','Valid venue','{}','${va}','${oldDate}','${oldDate}');`);
  await migration("20261222120000_layout_templates.sql");
  await db.exec(
    "grant select,insert,update,delete on public.venues,public.layout_templates to authenticated,anon;",
  );
}, 30000);
afterEach(async () => {
  await db.exec("reset role");
});
afterAll(async () => {
  await db.close();
});
describe("Real local PostgreSQL migration/RLS (PGlite, not remote Supabase)", () => {
  it("renames the table and preserves data and timestamps", async () => {
    const { rows } = await db.query<{ old: string | null; new: string }>(
      "select to_regclass('public.layouts')::text as old,to_regclass('public.layout_templates')::text as new",
    );
    expect(rows[0]).toEqual({ old: null, new: "layout_templates" });
    const result = await db.query<{
      created_at: Date;
      updated_at: Date;
      definition: unknown;
      legacy_venue_id: string;
    }>("select * from layout_templates where name='B legacy'");
    expect(result.rows[0].definition).toEqual({ keep: "unchanged" });
    expect(result.rows[0].legacy_venue_id).toBe("malformed");
    expect(result.rows[0].created_at.toISOString()).toBe(oldDate);
    expect(result.rows[0].updated_at.toISOString()).toBe(oldDate);
    expect(
      (await db.query("select * from layout_templates")).rows,
    ).toHaveLength(4);
  });
  it("recovers invalid and cross-owner associations per owner while retaining valid ones", async () => {
    const result = await db.query<{
      user_id: string;
      owner: string;
      name: string;
      venue_id: string;
    }>(
      "select l.*,v.user_id as owner from layout_templates l join venues v on v.id=l.venue_id",
    );
    expect(result.rows.every((r) => r.user_id === r.owner)).toBe(true);
    expect(result.rows.find((r) => r.name === "Valid venue")?.venue_id).toBe(
      va,
    );
    expect(result.rows.find((r) => r.name === "A legacy")?.venue_id).toBe(
      result.rows.find((r) => r.name === "Foreign venue")?.venue_id,
    );
    expect(result.rows.find((r) => r.name === "A legacy")?.venue_id).not.toBe(
      result.rows.find((r) => r.name === "B legacy")?.venue_id,
    );
  });
  it("isolates reads for A, B and anonymous clients", async () => {
    await asUser(a);
    expect(
      (
        await db.query<{ user_id: string }>("select * from layout_templates")
      ).rows.every((r) => r.user_id === a),
    ).toBe(true);
    await asUser(b);
    expect(
      (await db.query("select * from layout_templates")).rows,
    ).toHaveLength(1);
    await asUser("", "anon");
    expect(
      (await db.query("select * from layout_templates")).rows,
    ).toHaveLength(0);
    await expect(
      db.exec(
        `insert into layout_templates(venue_id,name,definition) values('${va}','Anon','{}')`,
      ),
    ).rejects.toThrow();
  });
  it("blocks owner spoofing and linking to a foreign venue", async () => {
    await asUser(a);
    await expect(
      db.exec(
        `insert into layout_templates(user_id,venue_id,name,definition) values('${b}','${vb}','Spoof','{}')`,
      ),
    ).rejects.toThrow();
    await expect(
      db.exec(
        `insert into layout_templates(venue_id,name,definition) values('${vb}','Foreign','{}')`,
      ),
    ).rejects.toThrow();
    await expect(
      db.exec(
        `update layout_templates set venue_id='${vb}' where name='Valid venue'`,
      ),
    ).rejects.toThrow();
    await expect(
      db.exec(
        `update layout_templates set user_id='${b}' where name='Valid venue'`,
      ),
    ).rejects.toThrow();
  });
  it("prevents cross-owner update/delete and protects venues with templates", async () => {
    await asUser(a);
    expect(
      (
        await db.query(
          "update layout_templates set name='stolen' where name='B legacy' returning id",
        )
      ).rows,
    ).toHaveLength(0);
    expect(
      (
        await db.query(
          "delete from layout_templates where name='B legacy' returning id",
        )
      ).rows,
    ).toHaveLength(0);
    await expect(
      db.exec(`delete from venues where id='${va}'`),
    ).rejects.toThrow();
  });
  it("allows own CRUD, assigns ownership and advances updated_at", async () => {
    await asUser(a);
    const { rows } = await db.query<{ id: string; user_id: string }>(
      `insert into layout_templates(venue_id,name,definition) values('${va}','New','{}') returning id,user_id`,
    );
    expect(rows[0].user_id).toBe(a);
    const changed = await db.query<{ updated_at: Date }>(
      `update layout_templates set name='Updated' where id='${rows[0].id}' returning updated_at`,
    );
    expect(changed.rows[0].updated_at.getTime()).toBeGreaterThan(
      new Date(oldDate).getTime(),
    );
    expect(
      (
        await db.query(
          `delete from layout_templates where id='${rows[0].id}' returning id`,
        )
      ).rows,
    ).toHaveLength(1);
  });
});

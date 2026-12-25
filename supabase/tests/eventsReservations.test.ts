import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
const db = new PGlite()
const a = '11111111-1111-4111-8111-111111111111',
  b = '22222222-2222-4222-8222-222222222222'
const va = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  vb = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  ta = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa',
  tb = 'bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb'
const layout = {
  version: 1,
  width: 900,
  height: 560,
  objects: [
    {
      id: 't1',
      type: 'table',
      number: 1,
      shape: 'rectangle',
      width: 120,
      height: 70,
      x: 300,
      y: 250,
      rotation: 0,
    },
    {
      id: 't2',
      type: 'table',
      number: 2,
      shape: 'circle',
      width: 100,
      height: 100,
      x: 600,
      y: 300,
      rotation: 0,
    },
    { id: 'c1', type: 'chair', tableId: 't1', x: 220, y: 250, rotation: 0 },
    { id: 'c2', type: 'chair', tableId: 't1', x: 380, y: 250, rotation: 0 },
    { id: 'stage', type: 'stage', width: 100, height: 50, x: 450, y: 100, rotation: 0 },
    { id: 'wall', type: 'wall', width: 200, height: 20, x: 450, y: 450, rotation: 0 },
    { id: 'pillar', type: 'pillar', width: 40, height: 40, x: 100, y: 100, rotation: 0 },
  ],
}
async function user(id = a, role = 'authenticated') {
  await db.exec(
    `reset role; select set_config('request.jwt.claim.sub','${id}',false); set role ${role}`,
  )
}
async function event(id = crypto.randomUUID(), template = ta, venue = va) {
  const { rows } = await db.query<{ id: string; layout_snapshot: typeof layout; revision: number }>(
    'select * from public.create_event($1,$2,$3,$4,$5)',
    [id, venue, template, 'Show', '2027-01-05'],
  )
  return rows[0]
}
async function tables(eventId: string) {
  return (
    await db.query<{ id: string; source_table_id: string; capacity: number }>(
      'select * from event_tables where event_id=$1 order by number',
      [eventId],
    )
  ).rows
}
async function reserve(
  eventId: string,
  tableId: string,
  names = ['Alice'],
  id = crypto.randomUUID(),
) {
  return db.query<{ id: string }>('select * from public.create_reservation($1,$2,$3,$4,$5)', [
    id,
    eventId,
    tableId,
    'Contact',
    names,
  ])
}
async function overview(id: string) {
  return (
    await db.query<{
      data: {
        event: { layout_snapshot: typeof layout; revision: number }
        tables: { capacity: number; reserved: number }[]
        reservations: { guests: { name: string }[] }[]
      }
    }>('select public.event_overview($1) as data', [id])
  ).rows[0].data
}
beforeAll(async () => {
  await db.exec(`create schema auth; create role authenticated; create role anon; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema public,auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;
 insert into auth.users values('${a}'),('${b}');`)
  const dir = new URL('../migrations/', import.meta.url)
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort())
    await db.exec(readFileSync(new URL(file, dir), 'utf8'))
  await db.exec(`grant select,insert,update,delete on public.venues,public.layout_templates to authenticated;
 insert into venues(id,user_id,name) values('${va}','${a}','A venue'),('${vb}','${b}','B venue');`)
  await db.query(
    'insert into layout_templates(id,user_id,venue_id,name,definition) values($1,$2,$3,$4,$5),($6,$7,$8,$9,$10)',
    [ta, a, va, 'A layout', JSON.stringify(layout), tb, b, vb, 'B layout', JSON.stringify(layout)],
  )
}, 30000)
afterEach(async () => {
  await db.exec('reset role')
})
afterAll(async () => {
  await db.close()
})
describe('Events/reservations: actual local PostgreSQL/RLS, not remote Supabase', () => {
  it('copies the persisted snapshot and derives tables, including zero-chair tables', async () => {
    await user()
    const e = await event()
    expect(e.layout_snapshot).toEqual(layout)
    const t = await tables(e.id)
    expect(t.map((t) => [t.source_table_id, t.capacity])).toEqual([
      ['t1', 2],
      ['t2', 0],
    ])
    const copy = structuredClone(layout)
    copy.objects[0].x = 310
    await db.query('update layout_templates set definition=$1 where id=$2', [
      JSON.stringify(copy),
      ta,
    ])
    expect((await overview(e.id)).event.layout_snapshot).toEqual(layout)
    await db.query('update layout_templates set definition=$1 where id=$2', [
      JSON.stringify(layout),
      ta,
    ])
  })
  it('creates idempotently and rejects reusing a request for different data', async () => {
    await user()
    const id = crypto.randomUUID()
    await event(id)
    await event(id)
    expect(await tables(id)).toHaveLength(2)
    await expect(
      db.query('select * from create_event($1,$2,$3,$4,$5)', [
        id,
        va,
        ta,
        'Different',
        '2027-01-05',
      ]),
    ).rejects.toThrow('different event')
  })
  it('validates names, dates, ownership and venue-template matching', async () => {
    await user()
    for (const [venue, template, name, date] of [
      [va, ta, ' ', '2027-01-01'],
      [va, ta, 'Show', null],
      [va, ta, 'Show', '2027-02-30'],
      [vb, tb, 'Show', '2027-01-01'],
      [va, tb, 'Show', '2027-01-01'],
      [vb, ta, 'Show', '2027-01-01'],
    ]) {
      await expect(
        db.query('select * from create_event($1,$2,$3,$4,$5)', [
          crypto.randomUUID(),
          venue,
          template,
          name,
          date,
        ]),
      ).rejects.toThrow()
    }
    await expect(event(crypto.randomUUID(), crypto.randomUUID())).rejects.toThrow('not accessible')
  })
  it('rejects orphan chairs, duplicated IDs/numbers and invalid geometry without events', async () => {
    await user()
    const broken = [
      {
        ...layout,
        objects: [...layout.objects, { id: 'orphan', type: 'chair', x: 100, y: 100, rotation: 0 }],
      },
      { ...layout, objects: [...layout.objects, layout.objects[0]] },
      { ...layout, objects: layout.objects.map((o) => (o.id === 't2' ? { ...o, number: 1 } : o)) },
      { ...layout, width: 0 },
    ]
    for (const definition of broken) {
      await db.query('update layout_templates set definition=$1 where id=$2', [
        JSON.stringify(definition),
        ta,
      ])
      const id = crypto.randomUUID()
      await expect(event(id)).rejects.toThrow()
      expect((await db.query('select * from events where id=$1', [id])).rows).toHaveLength(0)
    }
    await db.query('update layout_templates set definition=$1 where id=$2', [
      JSON.stringify(layout),
      ta,
    ])
  })
  it('allows an empty valid layout with zero event tables', async () => {
    await user()
    await db.query('update layout_templates set definition=$1 where id=$2', [
      JSON.stringify({ ...layout, objects: [] }),
      ta,
    ])
    const e = await event()
    expect(await tables(e.id)).toEqual([])
    await db.query('update layout_templates set definition=$1 where id=$2', [
      JSON.stringify(layout),
      ta,
    ])
  })
  it('rolls back event and all table inserts if generation fails partway', async () => {
    await db.exec(
      "create function public.test_table_failure() returns trigger language plpgsql as $$begin if new.number=2 then raise exception 'Injected table failure'; end if; return new; end$$; create trigger test_table_failure before insert on event_tables for each row execute function public.test_table_failure()",
    )
    const id = crypto.randomUUID()
    await user()
    await expect(event(id)).rejects.toThrow('Injected')
    expect((await db.query('select * from events where id=$1', [id])).rows).toHaveLength(0)
    expect(await tables(id)).toEqual([])
    await db.exec(
      'reset role;drop trigger test_table_failure on event_tables;drop function public.test_table_failure()',
    )
  })
  it('reserves at the exact limit, counts guests only, and rejects excess atomically', async () => {
    await user()
    const e = await event(),
      t = await tables(e.id),
      id = crypto.randomUUID()
    await reserve(e.id, t[0].id, ['Alice', 'Bob'], id)
    await reserve(e.id, t[0].id, ['Alice', 'Bob'], id)
    const before = await overview(e.id)
    expect(before.tables[0]).toMatchObject({ capacity: 2, reserved: 2 })
    expect(before.reservations).toHaveLength(1)
    expect(before.reservations[0].guests.map((g) => g.name)).toEqual(['Alice', 'Bob'])
    await expect(reserve(e.id, t[0].id, ['Extra'])).rejects.toThrow('Not enough seats')
    await expect(reserve(e.id, t[1].id, ['Zero capacity'])).rejects.toThrow('Not enough seats')
    expect(await overview(e.id)).toEqual(before)
  })
  it('rolls back reservation and guests when a later guest write fails', async () => {
    await user()
    const e = await event(),
      t = await tables(e.id)
    await db.exec(
      "reset role;create function public.test_guest_failure() returns trigger language plpgsql as $$begin if new.name='FAIL' then raise exception 'Injected guest failure'; end if; return new; end$$;create trigger test_guest_failure before insert on guests for each row execute function public.test_guest_failure()",
    )
    await user()
    await expect(reserve(e.id, t[0].id, ['First', 'FAIL'])).rejects.toThrow('Injected')
    expect((await overview(e.id)).reservations).toEqual([])
    expect((await overview(e.id)).tables[0].reserved).toBe(0)
    await db.exec(
      'reset role;drop trigger test_guest_failure on guests;drop function public.test_guest_failure()',
    )
  })
  it('rejects missing guest/contact names, wrong tables and wrong events without partial writes', async () => {
    await user()
    const e = await event(),
      other = await event(),
      t = await tables(e.id)
    for (const names of [[], [''], ['Valid', '  ']])
      await expect(reserve(e.id, t[0].id, names)).rejects.toThrow('names are required')
    await expect(
      db.query('select * from create_reservation($1,$2,$3,$4,$5)', [
        crypto.randomUUID(),
        e.id,
        t[0].id,
        ' ',
        ['Alice'],
      ]),
    ).rejects.toThrow()
    await expect(reserve(other.id, t[0].id)).rejects.toThrow('not accessible')
    await expect(reserve(e.id, crypto.randomUUID())).rejects.toThrow('not accessible')
    expect((await overview(e.id)).reservations).toEqual([])
  })
  it('denies direct mutations and anonymous RPC access', async () => {
    await user()
    const e = await event(),
      t = await tables(e.id)
    await reserve(e.id, t[0].id)
    for (const table of ['events', 'event_tables', 'reservations', 'guests']) {
      expect(
        (
          await db.query<{ allowed: boolean }>(
            "select has_table_privilege(current_user,$1,'INSERT') as allowed",
            [table],
          )
        ).rows[0].allowed,
      ).toBe(false)
      await expect(db.exec(`delete from ${table}`)).rejects.toThrow('permission denied')
      await expect(db.exec(`update ${table} set user_id='${b}'`)).rejects.toThrow(
        'permission denied',
      )
      await expect(db.exec(`insert into ${table} default values`)).rejects.toThrow(
        'permission denied',
      )
    }
    await user('', 'anon')
    await expect(event()).rejects.toThrow('permission denied')
    await expect(reserve(e.id, t[0].id)).rejects.toThrow('permission denied')
    await expect(db.query('select event_overview($1)', [e.id])).rejects.toThrow('permission denied')
  })
  it('isolates all four tables between users and denies foreign RPC operations', async () => {
    await user()
    const e = await event(),
      t = await tables(e.id)
    await reserve(e.id, t[0].id)
    await user(b)
    for (const table of ['events', 'event_tables', 'reservations', 'guests'])
      expect(
        (
          await db.query(
            `select * from ${table} where event_id=$1`.replace(
              'events where event_id',
              'events where id',
            ),
            [e.id],
          )
        ).rows,
      ).toEqual([])
    expect(await overview(e.id)).toBeNull()
    await expect(reserve(e.id, t[0].id)).rejects.toThrow('not accessible')
    await expect(
      db.query('select * from save_event_geometry($1,$2,$3)', [e.id, 1, JSON.stringify(layout)]),
    ).rejects.toThrow('not accessible')
    const own = await event(crypto.randomUUID(), tb, vb)
    expect((await overview(own.id)).tables).toHaveLength(2)
  })
  it('protects historical event sources from deletion', async () => {
    await user()
    await event()
    await expect(db.query('delete from layout_templates where id=$1', [ta])).rejects.toThrow(
      'foreign key',
    )
    await expect(db.query('delete from venues where id=$1', [va])).rejects.toThrow('foreign key')
  })
  it('updates event geometry with revision protection while preserving template, table identity and occupancy', async () => {
    await user()
    const e = await event(),
      t = await tables(e.id)
    await reserve(e.id, t[0].id)
    const moved = structuredClone(layout)
    moved.objects[0].x = 310
    moved.objects[2].x = 230
    moved.objects[3].x = 390
    await db.query('select * from save_event_geometry($1,$2,$3)', [e.id, 1, JSON.stringify(moved)])
    const result = await overview(e.id)
    expect(result.event.layout_snapshot).toEqual(moved)
    expect(result.event.revision).toBe(2)
    expect(result.tables[0].reserved).toBe(1)
    expect(
      (await tables(e.id)).map(({ id, source_table_id, capacity }) => ({
        id,
        source_table_id,
        capacity,
      })),
    ).toEqual(t.map(({ id, source_table_id, capacity }) => ({ id, source_table_id, capacity })))
    expect(
      (
        await db.query<{ definition: unknown }>(
          'select definition from layout_templates where id=$1',
          [ta],
        )
      ).rows[0].definition,
    ).toEqual(layout)
    await expect(
      db.query('select * from save_event_geometry($1,$2,$3)', [e.id, 1, JSON.stringify(layout)]),
    ).rejects.toThrow('Reload')
    for (const changed of [
      { ...layout, objects: layout.objects.filter((o) => o.id !== 'c1') },
      {
        ...layout,
        objects: layout.objects.map((o) => (o.id === 'c1' ? { ...o, tableId: 't2' } : o)),
      },
      { ...layout, objects: layout.objects.map((o) => (o.id === 't1' ? { ...o, number: 4 } : o)) },
    ])
      await expect(
        db.query('select * from save_event_geometry($1,$2,$3)', [e.id, 2, JSON.stringify(changed)]),
      ).rejects.toThrow('geometry-only')
  })
  it('serializes queued capacity requests locally (one PGlite connection, not independent-session concurrency)', async () => {
    await user()
    const e = await event(),
      t = await tables(e.id)
    const result = await Promise.allSettled([
      reserve(e.id, t[0].id, ['A', 'B']),
      reserve(e.id, t[0].id, ['C', 'D']),
    ])
    expect(result.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect((await overview(e.id)).tables[0].reserved).toBe(2)
    const fn = await db.query<{ definition: string }>(
      "select pg_get_functiondef('public.create_reservation(uuid,uuid,uuid,text,text[])'::regprocedure) as definition",
    )
    expect(fn.rows[0].definition).toContain('for update')
  })
})

it('enforces composite relationships even for trusted database writes', async () => {
  await user()
  const e = await event(),
    t = await tables(e.id)
  await db.exec('reset role')
  await expect(
    db.query(
      'insert into events(user_id,venue_id,layout_template_id,layout_snapshot,name,date) values($1,$2,$3,$4,$5,$6)',
      [a, vb, ta, JSON.stringify(layout), 'Mismatch', '2027-01-01'],
    ),
  ).rejects.toThrow('foreign key')
  await expect(
    db.query(
      'insert into reservations(user_id,event_id,event_table_id,contact) values($1,$2,$3,$4)',
      [b, e.id, t[0].id, 'Foreign'],
    ),
  ).rejects.toThrow('foreign key')
})

it('retains the last seat after rejected retries and rejects changed idempotent payloads', async () => {
  await user()
  const e = await event(),
    t = await tables(e.id),
    id = crypto.randomUUID()
  await reserve(e.id, t[0].id, ['First'], id)
  await expect(reserve(e.id, t[0].id, ['Different'], id)).rejects.toThrow('different reservation')
  const revision = await db.query<{ reservation_revision: number }>(
    'select reservation_revision from event_tables where id=$1',
    [t[0].id],
  )
  expect(Number(revision.rows[0].reservation_revision)).toBe(1)
  await reserve(e.id, t[0].id, ['Last'])
  expect((await overview(e.id)).tables[0].reserved).toBe(2)
})

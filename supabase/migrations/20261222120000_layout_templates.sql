begin;

alter table public.layouts rename to layout_templates;
alter table public.layout_templates add column legacy_venue_id text;
-- Preserve the original association and timestamps, including malformed legacy IDs.
alter table public.layout_templates disable trigger layouts_set_updated_at;
update public.layout_templates set legacy_venue_id = venue_id;

-- A stable recovery ID per owner makes the transition deterministic.
insert into public.venues (id, user_id, name, description)
select distinct md5('venue-planner:recovery:' || l.user_id::text)::uuid,
  l.user_id, 'Recovered layouts', 'Legacy layouts without a valid owned venue.'
from public.layout_templates l
where not exists (
  select 1 from public.venues v
  where v.id::text = lower(trim(l.venue_id)) and v.user_id = l.user_id
)
on conflict (id) do nothing;

-- Abort rather than mix owners in the unlikely event of a recovery-ID collision.
do $$
begin
  if exists (
    select 1 from public.layout_templates l
    where not exists (select 1 from public.venues v where v.id::text = lower(trim(l.venue_id)) and v.user_id = l.user_id)
    and not exists (select 1 from public.venues v where v.id = md5('venue-planner:recovery:' || l.user_id::text)::uuid and v.user_id = l.user_id)
  ) then raise exception 'Recovery venue ownership conflict'; end if;
end $$;

update public.layout_templates l
set venue_id = md5('venue-planner:recovery:' || l.user_id::text)::uuid::text
where not exists (select 1 from public.venues v where v.id::text = lower(trim(l.venue_id)) and v.user_id = l.user_id);

alter table public.layout_templates alter column venue_id drop default;
alter table public.layout_templates alter column venue_id type uuid using trim(venue_id)::uuid;
alter table public.layout_templates enable trigger layouts_set_updated_at;
alter table public.venues add constraint venues_id_user_id_key unique (id, user_id);
alter table public.layout_templates add constraint layout_templates_owned_venue_fk
  foreign key (venue_id, user_id) references public.venues(id, user_id) on delete restrict on update restrict;
create index layout_templates_venue_id_idx on public.layout_templates(venue_id);

-- Rename does not remove the previous policies; replace all four explicitly.
drop policy "Users can read their layouts" on public.layout_templates;
drop policy "Users can create their layouts" on public.layout_templates;
drop policy "Users can update their layouts" on public.layout_templates;
drop policy "Users can delete their layouts" on public.layout_templates;
alter table public.layout_templates enable row level security;
create policy "Read owned templates" on public.layout_templates for select to authenticated using (auth.uid() = user_id);
create policy "Create owned templates" on public.layout_templates for insert to authenticated with check (
  auth.uid() = user_id and exists (select 1 from public.venues v where v.id = venue_id and v.user_id = auth.uid())
);
create policy "Update owned templates" on public.layout_templates for update to authenticated using (auth.uid() = user_id) with check (
  auth.uid() = user_id and exists (select 1 from public.venues v where v.id = venue_id and v.user_id = auth.uid())
);
create policy "Delete owned templates" on public.layout_templates for delete to authenticated using (auth.uid() = user_id);
commit;

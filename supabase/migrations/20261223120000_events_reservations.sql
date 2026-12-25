begin;

alter table public.layout_templates add constraint layout_templates_event_source_key unique (id, venue_id, user_id);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  venue_id uuid not null,
  layout_template_id uuid not null,
  layout_snapshot jsonb not null,
  name text not null check (name ~ '[^[:space:]]'),
  date date not null check (date between date '0001-01-01' and date '9999-12-31'),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (venue_id, user_id) references public.venues(id, user_id) on delete restrict,
  foreign key (layout_template_id, venue_id, user_id) references public.layout_templates(id, venue_id, user_id) on delete restrict
);
create table public.event_tables (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  event_id uuid not null,
  source_table_id text not null,
  number bigint not null check (number > 0 and number <= 9007199254740991),
  capacity integer not null check (capacity >= 0),
  reservation_revision bigint not null default 0,
  unique (event_id, source_table_id),
  unique (event_id, number),
  unique (id, event_id, user_id),
  foreign key (event_id, user_id) references public.events(id, user_id) on delete restrict
);
create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  event_id uuid not null,
  event_table_id uuid not null,
  contact text not null check (contact ~ '[^[:space:]]'),
  created_at timestamptz not null default now(),
  unique (id, event_id, user_id),
  foreign key (event_table_id, event_id, user_id) references public.event_tables(id, event_id, user_id) on delete restrict
);
create table public.guests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  event_id uuid not null,
  reservation_id uuid not null,
  name text not null check (name ~ '[^[:space:]]'),
  position integer not null check (position >= 0),
  unique (reservation_id, position),
  foreign key (reservation_id, event_id, user_id) references public.reservations(id, event_id, user_id) on delete restrict
);
create index events_owner_date_idx on public.events(user_id, date);
create index events_template_idx on public.events(layout_template_id);
create index events_venue_idx on public.events(venue_id);
create index reservations_table_idx on public.reservations(event_table_id);
create index reservations_event_idx on public.reservations(event_id);
create index guests_reservation_idx on public.guests(reservation_id);
create index guests_event_idx on public.guests(event_id);
create trigger events_set_updated_at before update on public.events for each row execute function public.set_updated_at();

alter table public.events enable row level security;
alter table public.event_tables enable row level security;
alter table public.reservations enable row level security;
alter table public.guests enable row level security;
create policy "Read owned events" on public.events for select to authenticated using (auth.uid() = user_id);
create policy "Read owned event tables" on public.event_tables for select to authenticated using (auth.uid() = user_id);
create policy "Read owned reservations" on public.reservations for select to authenticated using (auth.uid() = user_id);
create policy "Read owned guests" on public.guests for select to authenticated using (auth.uid() = user_id);
-- All writes go through the narrow, authorized RPCs below. There are no write policies.
revoke all on public.events, public.event_tables, public.reservations, public.guests from public, anon, authenticated;
grant select on public.events, public.event_tables, public.reservations, public.guests to authenticated;

-- Same version-1 domain rules as the editor. Reject invalid persisted legacy data;
-- never repair/discard chairs while creating a historical snapshot.
create function public.validate_event_layout(p_layout jsonb) returns void
language plpgsql set search_path = '' as $$
declare o jsonb; w numeric; h numeric;
begin
  if jsonb_typeof(p_layout) is distinct from 'object' or p_layout->'version' is distinct from '1'::jsonb
    or jsonb_typeof(p_layout->'width') is distinct from 'number' or jsonb_typeof(p_layout->'height') is distinct from 'number'
    or jsonb_typeof(p_layout->'objects') is distinct from 'array' then
    raise exception 'Invalid layout structure. Correct and save the template first.';
  end if;
  w := (p_layout->>'width')::numeric; h := (p_layout->>'height')::numeric;
  if w < 100 or h < 100 or w > 4096 or h > 4096 then raise exception 'Invalid canvas dimensions.'; end if;
  for o in select value from jsonb_array_elements(p_layout->'objects') loop
    if jsonb_typeof(o) is distinct from 'object' or jsonb_typeof(o->'id') is distinct from 'string' or btrim(o->>'id') = ''
      or jsonb_typeof(o->'x') is distinct from 'number' or jsonb_typeof(o->'y') is distinct from 'number'
      or jsonb_typeof(o->'rotation') is distinct from 'number' or coalesce(o->>'type','') not in ('table','chair','stage','pillar','wall') then
      raise exception 'Invalid layout object or identifier.';
    end if;
    if abs((o->>'rotation')::numeric) > 1e308 then raise exception 'Rotation must be a finite JavaScript number.'; end if;
    if (o->>'x')::numeric < 0 or (o->>'x')::numeric > w or (o->>'y')::numeric < 0 or (o->>'y')::numeric > h then raise exception 'Object center outside the canvas.'; end if;
    if o->>'type' = 'chair' then
      if o ? 'number' and (jsonb_typeof(o->'number') <> 'number' or abs((o->>'number')::numeric) > 1e308) then raise exception 'Invalid chair number.'; end if;
      if jsonb_typeof(o->'tableId') is distinct from 'string' or not exists (
        select 1 from jsonb_array_elements(p_layout->'objects') t where t->>'type' = 'table' and t->>'id' = o->>'tableId'
      ) then raise exception 'Every chair must reference an existing table. Correct the template first.'; end if;
    else
      if jsonb_typeof(o->'width') is distinct from 'number' or jsonb_typeof(o->'height') is distinct from 'number' then raise exception 'Invalid object dimensions.'; end if;
      if (o->>'width')::numeric < 20 or (o->>'height')::numeric < 20 or (o->>'width')::numeric > w * 0.8 or (o->>'height')::numeric > h * 0.8 then raise exception 'Object dimensions outside the supported bounds.'; end if;
    end if;
    if o->>'type' = 'table' then
      if jsonb_typeof(o->'number') is distinct from 'number' or coalesce(o->>'shape','') not in ('rectangle','circle') then raise exception 'Invalid table number or shape.'; end if;
      if (o->>'number')::numeric < 1 or (o->>'number')::numeric > 9007199254740991 or trunc((o->>'number')::numeric) <> (o->>'number')::numeric then raise exception 'Table numbers must be positive safe integers.'; end if;
      if o->>'shape' = 'circle' and o->'width' <> o->'height' then raise exception 'Circular tables must have equal dimensions.'; end if;
    end if;
  end loop;
  if exists (select 1 from jsonb_array_elements(p_layout->'objects') entry group by entry->>'id' having count(*) > 1) then raise exception 'Duplicate layout object IDs.'; end if;
  if exists (select 1 from jsonb_array_elements(p_layout->'objects') entry where entry->>'type' = 'table' group by (entry->>'number')::numeric having count(*) > 1) then raise exception 'Duplicate table numbers.'; end if;
end $$;
revoke all on function public.validate_event_layout(jsonb) from public, anon, authenticated;

create function public.create_event(p_id uuid, p_venue_id uuid, p_template_id uuid, p_name text, p_date date)
returns public.events language plpgsql security definer set search_path = '' as $$
declare owner_id uuid := auth.uid(); snapshot jsonb; result public.events;
begin
  if owner_id is null then raise exception 'Authentication required.'; end if;
  if p_id is null or p_name is null or btrim(p_name) = '' or p_date is null or not (p_date between date '0001-01-01' and date '9999-12-31') then raise exception 'A name and valid date are required.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('event:' || owner_id::text || p_id::text, 0));
  select * into result from public.events where id = p_id and user_id = owner_id;
  if found then
    if result.venue_id <> p_venue_id or result.layout_template_id <> p_template_id or result.name <> btrim(p_name) or result.date <> p_date then raise exception 'Request already used for a different event.'; end if;
    return result;
  end if;
  select definition into snapshot from public.layout_templates
    where id = p_template_id and venue_id = p_venue_id and user_id = owner_id for share;
  if not found then raise exception 'Template or venue not found or not accessible.'; end if;
  perform public.validate_event_layout(snapshot);
  insert into public.events(id,user_id,venue_id,layout_template_id,layout_snapshot,name,date)
    values(p_id,owner_id,p_venue_id,p_template_id,snapshot,btrim(p_name),p_date) returning * into result;
  insert into public.event_tables(user_id,event_id,source_table_id,number,capacity)
    select owner_id,result.id,t->>'id',(t->>'number')::bigint,
      (select count(*) from jsonb_array_elements(snapshot->'objects') c where c->>'type' = 'chair' and c->>'tableId' = t->>'id')
    from jsonb_array_elements(snapshot->'objects') t where t->>'type' = 'table';
  return result;
end $$;

create function public.create_reservation(p_id uuid, p_event_id uuid, p_table_id uuid, p_contact text, p_guests text[])
returns public.reservations language plpgsql security definer set search_path = '' as $$
declare owner_id uuid := auth.uid(); target public.event_tables; result public.reservations; used bigint;
begin
  if owner_id is null then raise exception 'Authentication required.'; end if;
  if p_id is null or p_contact is null or btrim(p_contact) = '' or coalesce(cardinality(p_guests),0) = 0 or array_ndims(p_guests) <> 1
    or exists (select 1 from unnest(p_guests) n where n is null or btrim(n) = '') then raise exception 'Contact and all guest names are required.'; end if;
  -- Always lock before checking capacity. Every write path is serialized on this row.
  select * into target from public.event_tables where id = p_table_id and event_id = p_event_id and user_id = owner_id for update;
  if not found then raise exception 'Event table not found or not accessible.'; end if;
  select * into result from public.reservations where id = p_id and user_id = owner_id;
  if found then
    if result.event_id <> p_event_id or result.event_table_id <> p_table_id or result.contact <> btrim(p_contact)
      or (select array_agg(name order by position) from public.guests where reservation_id = result.id) <> (select array_agg(btrim(n) order by ord) from unnest(p_guests) with ordinality g(n,ord)) then
      raise exception 'Request already used for a different reservation.';
    end if;
    return result;
  end if;
  select count(*) into used from public.guests g join public.reservations r on r.id = g.reservation_id where r.event_table_id = target.id;
  if used + cardinality(p_guests) > target.capacity then raise exception 'Not enough seats available. Refresh availability and choose another table or fewer guests.'; end if;
  insert into public.reservations(id,user_id,event_id,event_table_id,contact) values(p_id,owner_id,p_event_id,p_table_id,btrim(p_contact)) returning * into result;
  insert into public.guests(user_id,event_id,reservation_id,name,position)
    select owner_id,p_event_id,result.id,btrim(n),ord - 1 from unnest(p_guests) with ordinality g(n,ord);
  -- Touch the locked row as well as locking it. Under REPEATABLE READ/SERIALIZABLE
  -- a waiting stale transaction must abort rather than count an older guest snapshot.
  update public.event_tables set reservation_revision = reservation_revision + 1 where id = target.id;
  return result;
end $$;

-- One statement snapshot for consistent counts, guests and event geometry.
create function public.event_overview(p_event_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'event',to_jsonb(e), 'venue_name',(select name from public.venues v where v.id = e.venue_id),
    'tables',coalesce((select jsonb_agg(to_jsonb(t) || jsonb_build_object('reserved',
      (select count(*) from public.guests g join public.reservations r on r.id = g.reservation_id where r.event_table_id = t.id)) order by t.number)
      from public.event_tables t where t.event_id = e.id),'[]'::jsonb),
    'reservations',coalesce((select jsonb_agg(to_jsonb(r) || jsonb_build_object('guests',
      (select jsonb_agg(to_jsonb(g) order by g.position) from public.guests g where g.reservation_id = r.id)) order by r.created_at,r.id)
      from public.reservations r where r.event_id = e.id),'[]'::jsonb)
  ) from public.events e where e.id = p_event_id;
$$;

-- Geometry only. Object identity, chair associations, table numbers/shapes and
-- all other metadata must remain byte-for-byte equal. Optimistic revision check.
create function public.save_event_geometry(p_event_id uuid, p_revision integer, p_snapshot jsonb)
returns public.events language plpgsql security definer set search_path = '' as $$
declare current_event public.events; before_objects jsonb; after_objects jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required.'; end if;
  select * into current_event from public.events where id = p_event_id and user_id = auth.uid() for update;
  if not found then raise exception 'Event not found or not accessible.'; end if;
  if p_revision is null or current_event.revision <> p_revision then raise exception 'Event layout changed. Reload before saving your geometry.'; end if;
  perform public.validate_event_layout(p_snapshot);
  select jsonb_agg(o - array['x','y','rotation','width','height'] order by o->>'id') into before_objects from jsonb_array_elements(current_event.layout_snapshot->'objects') o;
  select jsonb_agg(o - array['x','y','rotation','width','height'] order by o->>'id') into after_objects from jsonb_array_elements(p_snapshot->'objects') o;
  if (p_snapshot - 'objects') is distinct from (current_event.layout_snapshot - 'objects') or before_objects is distinct from after_objects then
    raise exception 'Event editing is geometry-only. Keep all objects, table numbers and chair associations unchanged.';
  end if;
  update public.events set layout_snapshot = p_snapshot, revision = revision + 1 where id = current_event.id returning * into current_event;
  return current_event;
end $$;

revoke all on function public.create_event(uuid,uuid,uuid,text,date) from public,anon,authenticated;
revoke all on function public.create_reservation(uuid,uuid,uuid,text,text[]) from public,anon,authenticated;
revoke all on function public.event_overview(uuid) from public,anon,authenticated;
revoke all on function public.save_event_geometry(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.create_event(uuid,uuid,uuid,text,date) to authenticated;
grant execute on function public.create_reservation(uuid,uuid,uuid,text,text[]) to authenticated;
grant execute on function public.event_overview(uuid) to authenticated;
grant execute on function public.save_event_geometry(uuid,integer,jsonb) to authenticated;
commit;

alter table public.layouts
  add column if not exists venue_id text not null default '00000000-0000-0000-0000-000000000000';

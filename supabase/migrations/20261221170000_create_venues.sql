create table public.venues (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (name ~ '[^[:space:]]'),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index venues_user_id_idx on public.venues(user_id);
alter table public.venues enable row level security;

create policy "Users can read their venues" on public.venues
  for select to authenticated using (auth.uid() = user_id);
create policy "Users can create their venues" on public.venues
  for insert to authenticated with check (auth.uid() = user_id);
create policy "Users can update their venues" on public.venues
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can delete their venues" on public.venues
  for delete to authenticated using (auth.uid() = user_id);

create trigger venues_set_updated_at before update on public.venues
  for each row execute function public.set_updated_at();

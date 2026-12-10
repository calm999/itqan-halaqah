-- Itqan (إتقان) Quran Circle Manager — Supabase Real-Time Cloud Sync Schema
-- Copy & run once in Supabase Dashboard -> SQL Editor

create table if not exists public.itqan_sync (
  room_id text primary key,
  state jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text default ''
);

alter table public.itqan_sync enable row level security;

drop policy if exists "itqan_sync_all" on public.itqan_sync;
create policy "itqan_sync_all"
  on public.itqan_sync
  for all
  using (true)
  with check (true);

alter publication supabase_realtime add table public.itqan_sync;

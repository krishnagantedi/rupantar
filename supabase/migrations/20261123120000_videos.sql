-- Finished videos, kept in cloud storage so every device signed in to the account sees them
create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  local_id text not null,
  project_id uuid references public.projects(id) on delete set null,
  project_title text not null default '',
  short_index int not null default 0,
  kind text not null check (kind in ('clip', 'ai')),
  title text not null default '',
  path text not null,
  thumb text not null default '',
  duration_ms int not null default 0,
  size_bytes bigint not null default 0,
  made_on text not null default 'web' check (made_on in ('web', 'app')),
  created_at timestamptz not null default now(),
  unique (user_id, local_id)
);
create index if not exists videos_user_created on public.videos (user_id, created_at desc);
alter table public.videos enable row level security;
create policy "own videos: read" on public.videos for select using (auth.uid() = user_id);
create policy "own videos: add" on public.videos for insert with check (auth.uid() = user_id);
create policy "own videos: delete" on public.videos for delete using (auth.uid() = user_id);

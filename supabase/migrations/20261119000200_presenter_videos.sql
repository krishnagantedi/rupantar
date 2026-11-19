-- HeyGen presenter renders, for monthly limits and so only the owner can fetch the result. Server only.
create table if not exists public.presenter_videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  heygen_id text not null,
  audio_path text,
  status text not null default 'rendering',
  created_at timestamptz not null default now()
);
create index if not exists presenter_videos_user_month on public.presenter_videos (user_id, created_at);
alter table public.presenter_videos enable row level security;
revoke all on public.presenter_videos from anon, authenticated;
grant select, insert, update, delete on public.presenter_videos to service_role;

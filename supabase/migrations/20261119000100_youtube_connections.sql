-- A user's connected YouTube channel. The refresh token is encrypted by the server; only the server reads this table.
create table if not exists public.youtube_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  channel_id text not null,
  channel_title text not null default '',
  refresh_token_enc text not null,
  created_at timestamptz not null default now()
);
alter table public.youtube_connections enable row level security;
revoke all on public.youtube_connections from anon, authenticated;
grant select, insert, update, delete on public.youtube_connections to service_role;

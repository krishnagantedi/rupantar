-- How a creator's Studio Shorts sound and look: their channel voice in words, their ElevenLabs voice, and defaults
create table public.studio_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  voice_profile text not null default '' check (char_length(voice_profile) <= 12000),
  eleven_voice_id text not null default '' check (char_length(eleven_voice_id) <= 60),
  eleven_voice_name text not null default '' check (char_length(eleven_voice_name) <= 80),
  updated_at timestamptz not null default now()
);
alter table public.studio_profiles enable row level security;
create policy "Own studio profile: read" on public.studio_profiles for select using ((select auth.uid()) = user_id);
create policy "Own studio profile: add" on public.studio_profiles for insert with check ((select auth.uid()) = user_id);
create policy "Own studio profile: change" on public.studio_profiles for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

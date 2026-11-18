-- Rupantar: initial schema (Phase 1)
-- Applied to project hpdsppizfjrhehczljwh on 2026-11-18.
-- Every table has row-level security; each creator can only see their own rows.
-- Tables the app writes from the server only (generations, usage, subscriptions)
-- give signed-in users read access and nothing else.

-- Helper: keep updated_at current
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Profiles: one row per user, created automatically at sign-up
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  content_language text not null default 'te' check (content_language in ('te', 'hi', 'ta', 'en')),
  writing_style text not null default 'mixed' check (writing_style in ('mixed', 'native', 'roman')),
  onboarded boolean not null default false,
  country text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Projects: one per video
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  source_type text not null check (source_type in ('youtube', 'upload')),
  source_url text,
  youtube_video_id text,
  storage_path text,
  duration_sec integer,
  content_language text not null check (content_language in ('te', 'hi', 'ta', 'en')),
  writing_style text not null check (writing_style in ('mixed', 'native', 'roman')),
  status text not null default 'draft'
    check (status in ('draft', 'uploading', 'transcribing', 'review', 'generating', 'ready', 'failed', 'needs-upload')),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index projects_user_created on public.projects (user_id, created_at desc);
create trigger projects_updated_at before update on public.projects
  for each row execute function public.set_updated_at();

-- Transcripts: written by the transcription job; the creator may edit lines
create table public.transcripts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null,
  segments jsonb not null default '[]'::jsonb,        -- [{at, native, roman, mixed}]
  edited_segments jsonb,                              -- creator's corrections
  cost_inr numeric(10, 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index transcripts_project on public.transcripts (project_id);
create index transcripts_user on public.transcripts (user_id);
create trigger transcripts_updated_at before update on public.transcripts
  for each row execute function public.set_updated_at();

-- Generations: the week of content, written by the generation job
create table public.generations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  model text not null,
  prompt_version text not null,
  output jsonb not null,                              -- {shorts, posts, thread, hashtags}
  tokens_in integer,
  tokens_out integer,
  cost_usd numeric(10, 4),
  created_at timestamptz not null default now()
);

create index generations_project on public.generations (project_id, created_at desc);
create index generations_user on public.generations (user_id);

-- Usage: one row per creator per billing month
create table public.usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  period_start date not null,
  videos_used integer not null default 0,
  minutes_used integer not null default 0,
  rolled_over integer not null default 0,
  primary key (user_id, period_start)
);

-- Subscriptions: kept in step by payment webhooks (Phase 6)
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  provider text not null check (provider in ('play', 'razorpay', 'stripe')),
  plan text not null check (plan in ('free', 'basic', 'pro')),
  currency text not null default 'INR',
  status text not null,
  current_period_end timestamptz,
  provider_ref text,
  updated_at timestamptz not null default now()
);

create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- Row-level security
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.transcripts enable row level security;
alter table public.generations enable row level security;
alter table public.usage enable row level security;
alter table public.subscriptions enable row level security;

create policy "Own profile: read" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "Own profile: update" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "Own projects: read" on public.projects for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own projects: create" on public.projects for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Own projects: update" on public.projects for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own projects: delete" on public.projects for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Own transcripts: read" on public.transcripts for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own transcripts: edit" on public.transcripts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "Own generations: read" on public.generations for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own usage: read" on public.usage for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own subscription: read" on public.subscriptions for select to authenticated using ((select auth.uid()) = user_id);

-- Grants (automatic grants are off for this project, so each is explicit)
grant usage on schema public to authenticated, service_role;
grant select on public.profiles to authenticated;
grant update (display_name, content_language, writing_style, onboarded, country) on public.profiles to authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select on public.transcripts to authenticated;
grant update (edited_segments) on public.transcripts to authenticated;
grant select on public.generations, public.usage, public.subscriptions to authenticated;
grant all on all tables in schema public to service_role;

-- Storage: private bucket for uploads; each creator writes only inside a folder named with their user id
insert into storage.buckets (id, name, public, file_size_limit)
values ('uploads', 'uploads', false, 524288000)
on conflict (id) do nothing;

create policy "Own uploads: read" on storage.objects for select to authenticated
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Own uploads: write" on storage.objects for insert to authenticated
  with check (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Own uploads: delete" on storage.objects for delete to authenticated
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);

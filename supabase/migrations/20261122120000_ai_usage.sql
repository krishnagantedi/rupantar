-- Every paid AI action: what it cost us, and what it counts against the creator's plan.
-- credits: AI videos (motion graphics 1, explainer 3, b-roll 1, dub 1); seconds: speech-to-text audio
create table public.ai_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  video text,                     -- groups the pieces of one AI video (its plan, voice and pictures)
  kind text not null,             -- ai_video, explainer, picture, broll, dub, captions
  credits integer not null default 0,
  seconds integer not null default 0,
  usd numeric(10, 5) not null default 0,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index ai_events_user_time on public.ai_events (user_id, created_at desc);
create index ai_events_video on public.ai_events (video) where video is not null;

alter table public.ai_events enable row level security;
create policy "Own AI use: read" on public.ai_events for select to authenticated using ((select auth.uid()) = user_id);
grant select on public.ai_events to authenticated;
grant all on public.ai_events to service_role;

-- This month's use (India time) for one creator
create or replace function public.ai_use_this_month(p_user uuid)
returns table (credits bigint, seconds bigint, usd numeric)
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(e.credits), 0), coalesce(sum(e.seconds), 0), coalesce(sum(e.usd), 0)
  from public.ai_events e
  where e.user_id = p_user
    and e.created_at >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
$$;
revoke all on function public.ai_use_this_month(uuid) from public, anon, authenticated;
grant execute on function public.ai_use_this_month(uuid) to service_role;

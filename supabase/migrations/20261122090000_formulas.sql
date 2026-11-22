-- Formulas a creator saves: a named set of edits applied to Shorts in one tap
create table public.formulas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  blurb text not null default '' check (char_length(blurb) <= 140),
  kind text not null check (kind in ('clip', 'ai')),
  steps jsonb not null,
  art jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index formulas_user_idx on public.formulas (user_id, updated_at desc);

alter table public.formulas enable row level security;

create policy "Own formulas: read" on public.formulas for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own formulas: add" on public.formulas for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Own formulas: change" on public.formulas for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own formulas: remove" on public.formulas for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.formulas to authenticated;

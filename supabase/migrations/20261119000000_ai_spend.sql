-- Daily paid-AI spend, for the Gemini budget cap. Server only.
create table if not exists public.ai_spend (
  day date not null,
  provider text not null,
  usd numeric not null default 0,
  primary key (day, provider)
);
alter table public.ai_spend enable row level security;
create or replace function public.add_ai_spend(p_provider text, p_usd numeric)
returns numeric language sql security definer set search_path = public as $$
  insert into public.ai_spend (day, provider, usd)
  values ((now() at time zone 'Asia/Kolkata')::date, p_provider, p_usd)
  on conflict (day, provider) do update set usd = ai_spend.usd + excluded.usd
  returning usd;
$$;
revoke all on function public.add_ai_spend(text, numeric) from public, anon, authenticated;
grant select, insert, update on public.ai_spend to service_role;
grant execute on function public.add_ai_spend(text, numeric) to service_role;

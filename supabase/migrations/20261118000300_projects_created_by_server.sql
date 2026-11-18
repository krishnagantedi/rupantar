-- Projects are created by the server (it checks plan limits first)
revoke insert on public.projects from authenticated;
drop policy if exists "Own projects: create" on public.projects;

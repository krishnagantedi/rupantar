-- The app may read and change studio profiles (each person only their own row, by the policies); nobody signed out may
revoke all on public.studio_profiles from anon, authenticated;
grant select, insert, update on public.studio_profiles to authenticated;
grant select, insert, update, delete on public.studio_profiles to service_role;

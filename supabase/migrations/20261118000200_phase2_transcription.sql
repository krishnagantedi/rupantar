-- Phase 2: track the Sarvam batch job behind each project
alter table public.projects add column sarvam_job_id text;
alter table public.projects add column input_file text;
create index projects_sarvam_job on public.projects (sarvam_job_id) where sarvam_job_id is not null;

-- One transcript per project
alter table public.transcripts add constraint transcripts_project_unique unique (project_id);
drop index if exists public.transcripts_project;

-- Creators may not change the server-managed columns on their projects
revoke update on public.projects from authenticated;
grant update (title) on public.projects to authenticated;

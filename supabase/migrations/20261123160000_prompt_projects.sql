-- Projects written from a description instead of a video: the user's idea, and the prompt written from it
alter table public.projects drop constraint if exists projects_source_type_check;
alter table public.projects add constraint projects_source_type_check check (source_type in ('youtube', 'upload', 'prompt'));
alter table public.projects add column if not exists idea text;
alter table public.projects add column if not exists prompt text;

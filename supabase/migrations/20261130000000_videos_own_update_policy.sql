create policy "own videos: change" on public.videos for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

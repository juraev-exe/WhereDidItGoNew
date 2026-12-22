-- Records rows a user deleted, so other devices delete them too instead of uploading them again.
create table if not exists public.sync_deletions (
  user_id uuid not null references auth.users(id) on delete cascade,
  table_name text not null,
  row_id text not null,
  deleted_at timestamptz not null default now(),
  primary key (user_id, table_name, row_id)
);

alter table public.sync_deletions enable row level security;

drop policy if exists "sync_deletions_user_policy" on public.sync_deletions;
create policy "sync_deletions_user_policy" on public.sync_deletions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

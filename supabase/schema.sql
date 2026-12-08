-- PlanForge Collaborative Project Management Schema (Supabase PostgreSQL)
-- Supports No-Login Unique Workspace ID collaboration + Realtime + Cloud File Storage

-- 1. Main Workspaces table storing the synchronized project document per unique ID
create table if not exists public.workspaces (
  id text primary key,
  name text not null,
  description text default '',
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Index for fast lookup by updated_at
create index if not exists idx_workspaces_updated_at on public.workspaces (updated_at desc);

-- Enable Row Level Security (open for unique Workspace ID collaboration without mandatory login)
alter table public.workspaces enable row level security;

drop policy if exists "Allow workspace read by id" on public.workspaces;
create policy "Allow workspace read by id"
  on public.workspaces for select
  using (true);

drop policy if exists "Allow workspace insert" on public.workspaces;
create policy "Allow workspace insert"
  on public.workspaces for insert
  with check (true);

drop policy if exists "Allow workspace update" on public.workspaces;
create policy "Allow workspace update"
  on public.workspaces for update
  using (true);

-- Enable Supabase Realtime for live multi-user collaboration
alter publication supabase_realtime add table public.workspaces;

-- 2. Cloud Storage Bucket for Workspace Files Dashboard (.pod, .xml, .xlsx, .pdf, etc.)
insert into storage.buckets (id, name, public)
values ('workspace-files', 'workspace-files', true)
on conflict (id) do nothing;

drop policy if exists "Public workspace files read" on storage.objects;
create policy "Public workspace files read"
  on storage.objects for select
  using (bucket_id = 'workspace-files');

drop policy if exists "Public workspace files upload" on storage.objects;
create policy "Public workspace files upload"
  on storage.objects for insert
  with check (bucket_id = 'workspace-files');

drop policy if exists "Public workspace files delete" on storage.objects;
create policy "Public workspace files delete"
  on storage.objects for delete
  using (bucket_id = 'workspace-files');

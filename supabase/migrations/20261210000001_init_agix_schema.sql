-- ============================================================================
-- AGIX Studio Creative Intelligence Database Schema (PostgreSQL / Supabase)
-- Migration: 20261210000001_init_agix_schema
-- ============================================================================

-- 1. Trigger helper for automatic updated_at timestamps (immutable search_path)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2. Studio Users / Profiles
create table if not exists public.users (
  id text primary key,
  auth_user_id uuid unique references auth.users(id) on delete cascade,
  name text not null,
  full_name text,
  email text not null unique,
  role text not null default 'Creative Director',
  avatar text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger users_set_updated_at
  before update on public.users
  for each row execute function public.set_updated_at();

alter table public.users enable row level security;

create policy "users_select_own" on public.users
  for select to authenticated
  using ((select auth.uid()) = auth_user_id);

create policy "users_insert_own" on public.users
  for insert to authenticated
  with check ((select auth.uid()) = auth_user_id);

create policy "users_update_own" on public.users
  for update to authenticated
  using ((select auth.uid()) = auth_user_id)
  with check ((select auth.uid()) = auth_user_id);

-- 3. Clients CRM
create table if not exists public.clients (
  id text primary key default ('client-' || replace(gen_random_uuid()::text, '-', '')),
  owner_id uuid references auth.users(id) on delete cascade,
  name text not null unique,
  contact text,
  company text,
  email text,
  phone text,
  status text not null default 'Active',
  notes text,
  projects_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists clients_owner_id_idx on public.clients (owner_id);

create trigger clients_set_updated_at
  before update on public.clients
  for each row execute function public.set_updated_at();

alter table public.clients enable row level security;

create policy "clients_select_own" on public.clients
  for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy "clients_insert_own" on public.clients
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "clients_update_own" on public.clients
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "clients_delete_own" on public.clients
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- 4. Brand Projects
create table if not exists public.projects (
  id text primary key,
  owner_id uuid references auth.users(id) on delete cascade,
  name text not null,
  client_id text references public.clients(id) on delete set null,
  client_name text not null,
  type text not null default 'Brand Identity',
  status text not null default 'In Progress',
  progress integer not null default 0 check (progress >= 0 and progress <= 100),
  notes text,
  visual_preview jsonb not null default '{}'::jsonb,
  canvas_objects jsonb not null default '[]'::jsonb,
  brand_brain jsonb,
  materials jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists projects_owner_id_idx on public.projects (owner_id);
create index if not exists projects_client_id_idx on public.projects (client_id);
create index if not exists projects_updated_at_idx on public.projects (updated_at desc);
create index if not exists projects_brand_brain_gin_idx on public.projects using gin (brand_brain);

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

alter table public.projects enable row level security;

create policy "projects_select_own" on public.projects
  for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy "projects_insert_own" on public.projects
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "projects_update_own" on public.projects
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "projects_delete_own" on public.projects
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- 5. Published Direction Versions
create table if not exists public.direction_versions (
  id text primary key default ('ver-' || replace(gen_random_uuid()::text, '-', '')),
  project_id text not null references public.projects(id) on delete cascade,
  direction_id text not null,
  version_number integer not null default 1,
  name text not null,
  description text,
  canvas_items jsonb not null default '[]'::jsonb,
  published_at timestamptz not null default now(),
  notes text,
  author text not null default 'Designer'
);

create index if not exists direction_versions_project_id_idx on public.direction_versions (project_id);
create index if not exists direction_versions_proj_dir_idx on public.direction_versions (project_id, direction_id);

alter table public.direction_versions enable row level security;

create policy "direction_versions_select_own" on public.direction_versions
  for select to authenticated
  using (exists (
    select 1 from public.projects p
    where p.id = project_id and p.owner_id = (select auth.uid())
  ));

create policy "direction_versions_insert_own" on public.direction_versions
  for insert to authenticated
  with check (exists (
    select 1 from public.projects p
    where p.id = project_id and p.owner_id = (select auth.uid())
  ));

create policy "direction_versions_update_own" on public.direction_versions
  for update to authenticated
  using (exists (
    select 1 from public.projects p
    where p.id = project_id and p.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.projects p
    where p.id = project_id and p.owner_id = (select auth.uid())
  ));

create policy "direction_versions_delete_own" on public.direction_versions
  for delete to authenticated
  using (exists (
    select 1 from public.projects p
    where p.id = project_id and p.owner_id = (select auth.uid())
  ));

-- 6. Token-gated Client Review Shares
create table if not exists public.review_shares (
  id text primary key default ('share-' || replace(gen_random_uuid()::text, '-', '')),
  token text not null unique,
  project_id text not null references public.projects(id) on delete cascade,
  direction_id text not null,
  access_level text not null default 'COMMENT',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

create index if not exists review_shares_project_id_idx on public.review_shares (project_id);

alter table public.review_shares enable row level security;

create policy "review_shares_select_own" on public.review_shares
  for select to authenticated
  using (exists (
    select 1 from public.projects p
    where p.id = project_id and p.owner_id = (select auth.uid())
  ));

create policy "review_shares_insert_own" on public.review_shares
  for insert to authenticated
  with check (exists (
    select 1 from public.projects p
    where p.id = project_id and p.owner_id = (select auth.uid())
  ));

create policy "review_shares_update_own" on public.review_shares
  for update to authenticated
  using (exists (
    select 1 from public.projects p
    where p.id = project_id and p.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.projects p
    where p.id = project_id and p.owner_id = (select auth.uid())
  ));

create policy "review_shares_delete_own" on public.review_shares
  for delete to authenticated
  using (exists (
    select 1 from public.projects p
    where p.id = project_id and p.owner_id = (select auth.uid())
  ));

-- 7. Client Reviews
create table if not exists public.client_reviews (
  id text primary key default ('rev-' || replace(gen_random_uuid()::text, '-', '')),
  direction_id text not null,
  version_id text not null references public.direction_versions(id) on delete cascade,
  client_token text not null,
  status text not null default 'Pending Review',
  feedback text,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists client_reviews_version_id_idx on public.client_reviews (version_id);
create index if not exists client_reviews_client_token_idx on public.client_reviews (client_token);

alter table public.client_reviews enable row level security;

create policy "client_reviews_select_own" on public.client_reviews
  for select to authenticated
  using (exists (
    select 1
    from public.direction_versions dv
    join public.projects p on p.id = dv.project_id
    where dv.id = version_id and p.owner_id = (select auth.uid())
  ));

create policy "client_reviews_insert_own" on public.client_reviews
  for insert to authenticated
  with check (exists (
    select 1
    from public.direction_versions dv
    join public.projects p on p.id = dv.project_id
    where dv.id = version_id and p.owner_id = (select auth.uid())
  ));

create policy "client_reviews_update_own" on public.client_reviews
  for update to authenticated
  using (exists (
    select 1
    from public.direction_versions dv
    join public.projects p on p.id = dv.project_id
    where dv.id = version_id and p.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1
    from public.direction_versions dv
    join public.projects p on p.id = dv.project_id
    where dv.id = version_id and p.owner_id = (select auth.uid())
  ));

create policy "client_reviews_delete_own" on public.client_reviews
  for delete to authenticated
  using (exists (
    select 1
    from public.direction_versions dv
    join public.projects p on p.id = dv.project_id
    where dv.id = version_id and p.owner_id = (select auth.uid())
  ));

-- 8. Spatial & Threaded Comments
create table if not exists public.comments (
  id text primary key default ('cmt-' || replace(gen_random_uuid()::text, '-', '')),
  direction_id text not null,
  version_id text not null references public.direction_versions(id) on delete cascade,
  author text not null,
  author_type text not null default 'client',
  content text not null,
  position_x double precision,
  position_y double precision,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists comments_version_id_idx on public.comments (version_id);
create index if not exists comments_direction_id_idx on public.comments (direction_id);

alter table public.comments enable row level security;

create policy "comments_select_own" on public.comments
  for select to authenticated
  using (exists (
    select 1
    from public.direction_versions dv
    join public.projects p on p.id = dv.project_id
    where dv.id = version_id and p.owner_id = (select auth.uid())
  ));

create policy "comments_insert_own" on public.comments
  for insert to authenticated
  with check (exists (
    select 1
    from public.direction_versions dv
    join public.projects p on p.id = dv.project_id
    where dv.id = version_id and p.owner_id = (select auth.uid())
  ));

create policy "comments_update_own" on public.comments
  for update to authenticated
  using (exists (
    select 1
    from public.direction_versions dv
    join public.projects p on p.id = dv.project_id
    where dv.id = version_id and p.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1
    from public.direction_versions dv
    join public.projects p on p.id = dv.project_id
    where dv.id = version_id and p.owner_id = (select auth.uid())
  ));

create policy "comments_delete_own" on public.comments
  for delete to authenticated
  using (exists (
    select 1
    from public.direction_versions dv
    join public.projects p on p.id = dv.project_id
    where dv.id = version_id and p.owner_id = (select auth.uid())
  ));

-- 9. Formal Client Approvals & Sign-Offs
create table if not exists public.approvals (
  id text primary key default ('appr-' || replace(gen_random_uuid()::text, '-', '')),
  direction_id text not null,
  version_id text not null references public.direction_versions(id) on delete cascade,
  client_name text not null,
  client_email text,
  status text not null default 'approved',
  feedback text,
  signature text,
  created_at timestamptz not null default now()
);

create index if not exists approvals_version_id_idx on public.approvals (version_id);

alter table public.approvals enable row level security;

create policy "approvals_select_own" on public.approvals
  for select to authenticated
  using (exists (
    select 1
    from public.direction_versions dv
    join public.projects p on p.id = dv.project_id
    where dv.id = version_id and p.owner_id = (select auth.uid())
  ));

create policy "approvals_insert_own" on public.approvals
  for insert to authenticated
  with check (exists (
    select 1
    from public.direction_versions dv
    join public.projects p on p.id = dv.project_id
    where dv.id = version_id and p.owner_id = (select auth.uid())
  ));

create policy "approvals_update_own" on public.approvals
  for update to authenticated
  using (exists (
    select 1
    from public.direction_versions dv
    join public.projects p on p.id = dv.project_id
    where dv.id = version_id and p.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1
    from public.direction_versions dv
    join public.projects p on p.id = dv.project_id
    where dv.id = version_id and p.owner_id = (select auth.uid())
  ));

create policy "approvals_delete_own" on public.approvals
  for delete to authenticated
  using (exists (
    select 1
    from public.direction_versions dv
    join public.projects p on p.id = dv.project_id
    where dv.id = version_id and p.owner_id = (select auth.uid())
  ));

-- 10. Creative Library Assets
create table if not exists public.library_items (
  id text primary key default ('lib-' || replace(gen_random_uuid()::text, '-', '')),
  owner_id uuid references auth.users(id) on delete cascade,
  type text not null check (type in ('font', 'color', 'palette', 'reference', 'direction')),
  name text not null,
  data jsonb not null default '{}'::jsonb,
  source text,
  tags jsonb not null default '[]'::jsonb,
  saved_at timestamptz not null default now()
);

create index if not exists library_items_owner_id_idx on public.library_items (owner_id);
create index if not exists library_items_type_idx on public.library_items (type);
create index if not exists library_items_saved_at_idx on public.library_items (saved_at desc);
create index if not exists library_items_tags_gin_idx on public.library_items using gin (tags);

alter table public.library_items enable row level security;

create policy "library_items_select_own" on public.library_items
  for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy "library_items_insert_own" on public.library_items
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "library_items_update_own" on public.library_items
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "library_items_delete_own" on public.library_items
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- 11. Workspace Activity Feed
create table if not exists public.activities (
  id text primary key default ('act-' || replace(gen_random_uuid()::text, '-', '')),
  owner_id uuid references auth.users(id) on delete cascade,
  project_id text references public.projects(id) on delete set null,
  project_name text,
  type text not null,
  title text not null,
  description text,
  actor_name text not null default 'Lucia Ramos',
  created_at timestamptz not null default now()
);

create index if not exists activities_owner_id_idx on public.activities (owner_id);
create index if not exists activities_project_id_idx on public.activities (project_id);
create index if not exists activities_created_at_idx on public.activities (created_at desc);

alter table public.activities enable row level security;

create policy "activities_select_own" on public.activities
  for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy "activities_insert_own" on public.activities
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "activities_delete_own" on public.activities
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- 12. Auth Signup Hook (private non-exposed schema, revoked from public roles)
create schema if not exists private;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, auth_user_id, name, full_name, email, avatar)
  values (
    new.id::text,
    new.id,
    coalesce(new.raw_user_meta_data->>'name', split_part(coalesce(new.email, 'designer'), '@', 1)),
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    coalesce(new.email, new.id::text || '@agix.local'),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function private.handle_new_user() from PUBLIC, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- 13. Storage Bucket for Brand Assets & Reference Media
insert into storage.buckets (id, name, public)
values ('brand-assets', 'brand-assets', false)
on conflict (id) do nothing;

create policy "brand_assets_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'brand-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "brand_assets_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'brand-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "brand_assets_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'brand-assets' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'brand-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "brand_assets_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'brand-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);

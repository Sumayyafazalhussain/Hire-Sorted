-- HireSorted: workspaces and their members.
--
-- A workspace is one company. Every table belongs to a workspace, and people
-- can only see the workspaces they are a member of. These rules live in the
-- database (row level security), so they hold even if the app has a bug.
--
-- Signed-out visitors (the "anon" role) get no access to anything.
-- Signed-in people (the "authenticated" role) get only what each table needs.
-- The server's secret key ("service_role") is for background work in later
-- steps, such as reading the inbox. It is never sent to the browser.

-- ---------------------------------------------------------------------------
-- A schema for helpers. The Data API doesn't expose it, so nobody can call
-- these functions or read these tables over the internet.
-- ---------------------------------------------------------------------------

create schema if not exists private;
revoke all on schema private from public;
-- Signed-in people need this so the access rules can call the helpers below.
-- It gives no access to anything in the schema by itself.
grant usage on schema private to authenticated, service_role;

-- Keeps updated_at current.
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Stops a row being moved from one workspace to another.
create function private.keep_workspace()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.workspace_id is distinct from old.workspace_id then
    raise exception 'A row can''t be moved to another workspace.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.set_updated_at() from public, anon, authenticated, service_role;
revoke all on function private.keep_workspace() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- workspaces: one company
-- ---------------------------------------------------------------------------

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  industry text not null check (char_length(industry) between 1 and 100),
  size text not null check (char_length(size) between 1 and 50),
  country text not null check (char_length(country) between 1 and 100),
  -- Unused candidates are deleted after this many months.
  retention_months smallint not null default 12 check (retention_months in (6, 12, 18, 24)),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.workspaces is 'One company using HireSorted.';

create trigger set_updated_at
  before update on public.workspaces
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- members: who belongs to which workspace, and their role
-- ---------------------------------------------------------------------------

create table public.members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Admins manage the inbox, the AI key and the workspace itself.
  -- Recruiters arrive with team invites in version 2.
  role text not null default 'recruiter' check (role in ('admin', 'recruiter')),
  -- The name shown in the app and the activity log.
  full_name text not null check (char_length(btrim(full_name)) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

comment on table public.members is 'Which people belong to which workspace, and their role.';

-- The access rules look people up by user_id on every request.
create index members_user_id_idx on public.members (user_id);

create trigger set_updated_at
  before update on public.members
  for each row execute function private.set_updated_at();

create trigger keep_workspace
  before update on public.members
  for each row execute function private.keep_workspace();

-- ---------------------------------------------------------------------------
-- Membership checks used by every access rule.
--
-- They run as the database owner so they can read members without going round
-- in circles through members' own rules. They only ever answer for the person
-- making the request (auth.uid()), never for anyone else.
-- ---------------------------------------------------------------------------

create function private.my_workspace_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.workspace_id
  from public.members m
  where m.user_id = (select auth.uid());
$$;

create function private.my_admin_workspace_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.workspace_id
  from public.members m
  where m.user_id = (select auth.uid())
    and m.role = 'admin';
$$;

revoke all on function private.my_workspace_ids() from public, anon, authenticated, service_role;
revoke all on function private.my_admin_workspace_ids() from public, anon, authenticated, service_role;
grant execute on function private.my_workspace_ids() to authenticated, service_role;
grant execute on function private.my_admin_workspace_ids() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Access
-- ---------------------------------------------------------------------------

alter table public.workspaces enable row level security;
alter table public.members enable row level security;

revoke all on table public.workspaces from anon, authenticated, service_role;
revoke all on table public.members from anon, authenticated, service_role;

-- Workspaces are created with public.create_workspace() (see the emails and
-- activity migration), which also makes the creator its admin.
grant select, delete on table public.workspaces to authenticated;
grant update (name, industry, size, country, retention_months) on table public.workspaces to authenticated;
grant select, insert, update, delete on table public.workspaces to service_role;

create policy "Members can see their workspaces"
  on public.workspaces for select
  to authenticated
  using (id in (select private.my_workspace_ids()));

create policy "Admins can change their workspace"
  on public.workspaces for update
  to authenticated
  using (id in (select private.my_admin_workspace_ids()))
  with check (id in (select private.my_admin_workspace_ids()));

create policy "Admins can delete their workspace"
  on public.workspaces for delete
  to authenticated
  using (id in (select private.my_admin_workspace_ids()));

-- Members are added by create_workspace(). Invites come in version 2.
grant select on table public.members to authenticated;
grant update (full_name) on table public.members to authenticated;
grant select, insert, update, delete on table public.members to service_role;

create policy "Members can see who is in their workspaces"
  on public.members for select
  to authenticated
  using (workspace_id in (select private.my_workspace_ids()));

create policy "People can change their own name"
  on public.members for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

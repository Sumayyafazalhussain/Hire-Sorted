-- HireSorted: the connected inbox, its emails, CV files and import progress.
--
-- The inbox password is not in this file. It is stored encrypted, apart from
-- these tables (see the secrets migration), so no table here can reveal it.

-- ---------------------------------------------------------------------------
-- email_connections: the inbox a workspace reads CVs from and sends emails from
-- ---------------------------------------------------------------------------

create table public.email_connections (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  email text not null check (char_length(email) between 3 and 320),
  -- Reading (IMAP), such as imap.gmail.com on port 993.
  imap_host text not null check (char_length(imap_host) between 1 and 255),
  imap_port integer not null default 993 check (imap_port between 1 and 65535),
  -- Sending (SMTP), such as smtp.gmail.com on port 465.
  smtp_host text not null check (char_length(smtp_host) between 1 and 255),
  smtp_port integer not null default 465 check (smtp_port between 1 and 65535),
  -- Lets HR move chosen emails to the inbox's Trash. Off unless an admin turns it on.
  mailbox_delete boolean not null default false,
  last_checked_at timestamptz,
  last_error text check (char_length(last_error) <= 1000),
  connected_by uuid default auth.uid(),
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.email_connections is 'The inbox each workspace connects, without its password.';

-- ---------------------------------------------------------------------------
-- inbox_messages: emails with a CV, as read from the inbox
-- ---------------------------------------------------------------------------

create table public.inbox_messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  -- Where the email is in the mailbox, so it is never loaded twice.
  message_id text check (char_length(message_id) <= 1000),
  imap_uid bigint,
  from_name text check (char_length(from_name) <= 200),
  from_email text not null check (char_length(from_email) <= 320),
  subject text not null default '' check (char_length(subject) <= 1000),
  -- The email's text, used to match it to a job.
  body_text text check (char_length(body_text) <= 20000),
  received_at timestamptz not null,
  -- The attachments' names, types and sizes. The files are downloaded only on import.
  attachments jsonb not null default '[]' check (jsonb_typeof(attachments) = 'array'),
  -- The job the email seems to be for, and how sure the match is.
  job_id uuid,
  match text check (match in ('strong', 'possible')),
  -- A problem found before import, such as a link instead of a file.
  problem text check (problem in ('link', 'unreadable', 'not-cv')),
  -- What happened on import, and the candidate it made or joined.
  outcome text check (outcome in ('imported', 'merged', 'unreadable', 'not-cv')),
  candidate_id uuid,
  -- Removed from HireSorted (it stays in the mailbox). Kept so it isn't loaded again.
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, job_id) references public.jobs (workspace_id, id) on delete set null (job_id),
  foreign key (workspace_id, candidate_id) references public.candidates (workspace_id, id) on delete set null (candidate_id)
);

comment on table public.inbox_messages is 'Emails with a CV: sender, subject, date and attachment names.';

create unique index inbox_messages_message_id_idx on public.inbox_messages (workspace_id, message_id)
  where message_id is not null;
create index inbox_messages_received_idx on public.inbox_messages (workspace_id, received_at desc);
create index inbox_messages_job_idx on public.inbox_messages (workspace_id, job_id);
create index inbox_messages_candidate_idx on public.inbox_messages (workspace_id, candidate_id);

-- When a candidate is deleted, the email they came from can be imported again.
create function private.free_email_for_import()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.candidate_id is not null and new.candidate_id is null and new.outcome in ('imported', 'merged') then
    new.outcome := null;
  end if;
  return new;
end;
$$;

revoke all on function private.free_email_for_import() from public, anon, authenticated, service_role;

create trigger free_email_for_import
  before update of candidate_id on public.inbox_messages
  for each row execute function private.free_email_for_import();

-- ---------------------------------------------------------------------------
-- cv_files: where each CV file is stored and where it came from
-- ---------------------------------------------------------------------------

create table public.cv_files (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  candidate_id uuid not null,
  -- The file's place in the private "cv-files" storage bucket. It always
  -- starts with the workspace's id, which is what the storage rules check.
  storage_path text not null unique
    check (char_length(storage_path) <= 500 and storage_path like (workspace_id::text || '/%')),
  file_name text not null check (char_length(file_name) between 1 and 255),
  file_type text not null check (file_type in ('pdf', 'word', 'image')),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  source text not null check (source in ('email', 'upload')),
  inbox_message_id uuid,
  -- A scan or photo, read with text recognition.
  scanned boolean not null default false,
  -- Checked for viruses before the AI reads it.
  scan_status text not null default 'pending' check (scan_status in ('pending', 'clean', 'infected')),
  -- The CV's text, read once at import, so the AI never has to read the file again.
  extracted_text text check (char_length(extracted_text) <= 500000),
  uploaded_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (workspace_id, candidate_id) references public.candidates (workspace_id, id) on delete cascade,
  foreign key (workspace_id, inbox_message_id) references public.inbox_messages (workspace_id, id)
    on delete set null (inbox_message_id)
);

comment on table public.cv_files is 'Each CV file: where it is stored and where it came from.';

create index cv_files_candidate_idx on public.cv_files (workspace_id, candidate_id);
create index cv_files_inbox_message_idx on public.cv_files (workspace_id, inbox_message_id);

-- ---------------------------------------------------------------------------
-- import_jobs: an import running in the background, and its progress
-- ---------------------------------------------------------------------------

create table public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  -- The job the CVs are imported for. Empty for "Don't add to a job yet".
  job_id uuid,
  source text not null check (source in ('inbox', 'upload')),
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed', 'cancelled')),
  total integer not null default 0 check (total >= 0),
  done integer not null default 0 check (done >= 0),
  failed integer not null default 0 check (failed >= 0),
  errors jsonb not null default '[]' check (jsonb_typeof(errors) = 'array'),
  started_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  foreign key (workspace_id, job_id) references public.jobs (workspace_id, id) on delete set null (job_id)
);

comment on table public.import_jobs is 'Imports running in the background: progress and any errors.';

create index import_jobs_created_idx on public.import_jobs (workspace_id, created_at desc);
create index import_jobs_job_idx on public.import_jobs (workspace_id, job_id);

-- ---------------------------------------------------------------------------
-- Keep updated_at current, and rows in their workspace
-- ---------------------------------------------------------------------------

create trigger set_updated_at before update on public.email_connections
  for each row execute function private.set_updated_at();

create trigger keep_workspace before update on public.email_connections
  for each row execute function private.keep_workspace();
create trigger keep_workspace before update on public.inbox_messages
  for each row execute function private.keep_workspace();
create trigger keep_workspace before update on public.cv_files
  for each row execute function private.keep_workspace();
create trigger keep_workspace before update on public.import_jobs
  for each row execute function private.keep_workspace();

-- ---------------------------------------------------------------------------
-- Access
-- ---------------------------------------------------------------------------

alter table public.email_connections enable row level security;
alter table public.inbox_messages enable row level security;
alter table public.cv_files enable row level security;
alter table public.import_jobs enable row level security;

revoke all on table public.email_connections, public.inbox_messages, public.cv_files, public.import_jobs
  from anon, authenticated, service_role;

grant select, insert, update, delete on table public.email_connections, public.inbox_messages,
  public.cv_files, public.import_jobs to service_role;

-- email_connections: everyone in the workspace can see which inbox is connected.
-- Only admins can turn Trash on or off, or disconnect. Connecting goes through
-- public.connect_inbox() (see the secrets migration), which stores the password.
grant select, delete on table public.email_connections to authenticated;
grant update (mailbox_delete) on table public.email_connections to authenticated;

create policy "Members can see their inbox connection"
  on public.email_connections for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));
create policy "Admins can turn Trash on or off"
  on public.email_connections for update to authenticated
  using (workspace_id in (select private.my_admin_workspace_ids()))
  with check (workspace_id in (select private.my_admin_workspace_ids()));
create policy "Admins can disconnect the inbox"
  on public.email_connections for delete to authenticated
  using (workspace_id in (select private.my_admin_workspace_ids()));

-- inbox_messages: the server loads emails from the inbox. People can read them,
-- and remove them from HireSorted (or undo that).
grant select on table public.inbox_messages to authenticated;
grant update (removed_at) on table public.inbox_messages to authenticated;

create policy "Members can see their inbox emails"
  on public.inbox_messages for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));
create policy "Members can remove inbox emails from HireSorted"
  on public.inbox_messages for update to authenticated
  using (workspace_id in (select private.my_workspace_ids()))
  with check (workspace_id in (select private.my_workspace_ids()));

-- cv_files: people can see, upload and delete CV files. Files are never changed.
grant select, insert, delete on table public.cv_files to authenticated;

create policy "Members can see their CV files"
  on public.cv_files for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));
create policy "Members can add CV files"
  on public.cv_files for insert to authenticated
  with check (workspace_id in (select private.my_workspace_ids()));
create policy "Members can delete their CV files"
  on public.cv_files for delete to authenticated
  using (workspace_id in (select private.my_workspace_ids()));

-- import_jobs: people can start an import and watch it. Only the server
-- updates its progress.
grant select on table public.import_jobs to authenticated;
grant insert (workspace_id, job_id, source, total) on table public.import_jobs to authenticated;

create policy "Members can see their imports"
  on public.import_jobs for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));
create policy "Members can start imports"
  on public.import_jobs for insert to authenticated
  with check (workspace_id in (select private.my_workspace_ids()));

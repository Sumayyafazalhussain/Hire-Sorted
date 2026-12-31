-- ---------------------------------------------------------------------------
-- Importing CVs from the inbox, and uploading them
--
-- The earlier migrations stay as they were. This one adds:
--   * the import list, so an import can stop and go on, and nothing is
--     imported twice
--   * where a person's details came from, and who may be the same person
--   * when each file was scanned for viruses
--   * the functions the server uses to import, upload and delete. Only the
--     server's secret key can call those. People and visitors can't.
--
-- It also takes rights away: people can no longer add, change or delete CV
-- files, people or a whole workspace directly, only through the app. That
-- keeps "Not scanned yet" true, and files and records together.
--
-- Nothing that's already stored is changed or removed.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- candidates: where the details came from, and two people with one address
-- ---------------------------------------------------------------------------

alter table public.candidates
  -- Scans and photos can't be read yet. Those people have the sender's name
  -- and address, or the name of the file, until text recognition reads them.
  add column details_from text not null default 'cv' check (details_from in ('cv', 'email', 'file')),
  -- Set by the server only when the same address came with a clearly
  -- different name. Everyone else with one address is one person.
  add column shares_email boolean not null default false;

drop index public.candidates_email_idx;
create unique index candidates_email_idx on public.candidates (workspace_id, lower(email))
  where email is not null and not shares_email;
create index candidates_any_email_idx on public.candidates (workspace_id, lower(email))
  where email is not null;
-- The last 10 digits: "+92 300 1234567" and "0300-1234567" are one phone.
create index candidates_phone_idx on public.candidates
  (workspace_id, (right(regexp_replace(phone, '\D', '', 'g'), 10)))
  where phone is not null;

-- Two people who may be one. They're never merged by themselves: HR decides.
create table public.possible_duplicates (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  candidate_id uuid not null,
  other_id uuid not null,
  -- The same address with another name, the same name and phone with another
  -- address, or the very same file with other details.
  reason text not null check (reason in ('email', 'phone', 'file')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, candidate_id, other_id),
  -- Each pair once.
  constraint possible_duplicates_order check (candidate_id < other_id),
  foreign key (workspace_id, candidate_id) references public.candidates (workspace_id, id) on delete cascade,
  foreign key (workspace_id, other_id) references public.candidates (workspace_id, id) on delete cascade
);

comment on table public.possible_duplicates is 'Pairs of candidates who may be the same person. Never merged automatically.';

create index possible_duplicates_other_idx on public.possible_duplicates (workspace_id, other_id);

alter table public.possible_duplicates enable row level security;
revoke all on table public.possible_duplicates from anon, authenticated, service_role;
grant select on table public.possible_duplicates to authenticated;
grant select, insert, update, delete on table public.possible_duplicates to service_role;

create policy "Members can see their possible duplicates"
  on public.possible_duplicates for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));

-- ---------------------------------------------------------------------------
-- cv_files: when a file was scanned, and its fingerprint
-- ---------------------------------------------------------------------------

alter table public.cv_files
  add column virus_scanned_at timestamptz,
  -- The same file always has the same fingerprint, so a second copy is noticed.
  add column sha256 text check (sha256 ~ '^[0-9a-f]{64}$'),
  -- Never "clean" or "infected" without a scan, whoever writes it.
  add constraint cv_files_scanned_when_checked check ((scan_status = 'pending') = (virus_scanned_at is null));

create index cv_files_sha256_idx on public.cv_files (workspace_id, sha256) where sha256 is not null;

-- ---------------------------------------------------------------------------
-- inbox_messages: more ways an import can end
-- ---------------------------------------------------------------------------

alter table public.inbox_messages
  drop constraint inbox_messages_outcome_check,
  add constraint inbox_messages_outcome_check check (outcome in (
    -- A new person, or another CV for someone who was already here.
    'imported', 'merged',
    'unreadable', 'unsafe', 'unsupported', 'too-big', 'not-cv',
    -- The email isn't in the mailbox any more.
    'gone',
    -- Tried three times. It can be imported again.
    'failed'
  )),
  -- The files that weren't kept, and why: [{"name": "...", "problem": "password"}]
  add column file_problems jsonb not null default '[]' check (jsonb_typeof(file_problems) = 'array');

-- Deleting a person used to make their email importable again. Now the email
-- leaves the Inbox together with them (see delete_people below).
drop trigger free_email_for_import on public.inbox_messages;
drop function private.free_email_for_import();

-- The same as before, and it clears the new column too. An email whose import
-- didn't work is forgotten like one that was never imported.
create or replace function private.forget_inbox_emails()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.inbox_messages
  where workspace_id = old.workspace_id
    and removed_at is null
    and (outcome is null or outcome in ('failed', 'gone'));

  update public.inbox_messages
  set from_name = null,
      from_email = '',
      subject = '',
      attachments = '[]',
      file_problems = '[]',
      imap_uid = null,
      uid_validity = null
  where workspace_id = old.workspace_id;
  return old;
end;
$$;

-- ---------------------------------------------------------------------------
-- import_jobs and import_items: the import list
-- ---------------------------------------------------------------------------

alter table public.import_jobs
  add constraint import_jobs_workspace_id_id_key unique (workspace_id, id),
  -- Why it's waiting, and until when. Set when the mail server or the virus
  -- scanner doesn't answer, so every CV waits instead of failing one by one.
  add column held_for text check (held_for in ('scanner', 'mail', 'password', 'ours')),
  add column held_until timestamptz,
  -- Files are still on their way until this time. The page that sends them
  -- keeps moving it on, so it stops by itself when that page is closed.
  add column sending_until timestamptz;

create table public.import_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  import_id uuid not null,
  -- One email from the inbox, or one uploaded file.
  inbox_message_id uuid,
  file_name text check (char_length(file_name) <= 255),
  position integer not null,
  status text not null default 'waiting' check (status in ('uploading', 'waiting', 'working', 'done', 'cancelled')),
  attempts smallint not null default 0,
  -- Whoever is working on it holds this ticket, until this time. An old
  -- ticket can't save anything.
  ticket uuid,
  work_until timestamptz,
  outcome text check (outcome in (
    'imported', 'merged', 'same-file', 'unreadable', 'unsafe', 'unsupported', 'too-big', 'not-cv', 'gone', 'failed'
  )),
  candidate_id uuid,
  new_people smallint not null default 0,
  file_problems jsonb not null default '[]' check (jsonb_typeof(file_problems) = 'array'),
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  constraint import_items_one_source check ((inbox_message_id is null) <> (file_name is null)),
  foreign key (workspace_id, import_id) references public.import_jobs (workspace_id, id) on delete cascade,
  foreign key (workspace_id, inbox_message_id) references public.inbox_messages (workspace_id, id) on delete cascade,
  foreign key (workspace_id, candidate_id) references public.candidates (workspace_id, id)
    on delete set null (candidate_id)
);

comment on table public.import_items is
  'What each import still has to do. Finished lines are removed after a day.';

-- One email can be in one running import only. This is what stops a double
-- click, or two tabs, from importing it twice.
create unique index import_items_one_import_idx on public.import_items (workspace_id, inbox_message_id)
  where status in ('waiting', 'working');
create index import_items_import_idx on public.import_items (workspace_id, import_id, position);
create index import_items_email_idx on public.import_items (workspace_id, inbox_message_id);
create index import_items_candidate_idx on public.import_items (workspace_id, candidate_id);
create index import_items_open_idx on public.import_items (workspace_id, created_at, position)
  where status in ('uploading', 'waiting', 'working');

create trigger keep_workspace before update on public.import_items
  for each row execute function private.keep_workspace();

alter table public.import_items enable row level security;
revoke all on table public.import_items from anon, authenticated, service_role;
grant select on table public.import_items to authenticated;
grant select, insert, update, delete on table public.import_items to service_role;

create policy "Members can see their import list"
  on public.import_items for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));

-- ---------------------------------------------------------------------------
-- Rights: these now go through the server only
-- ---------------------------------------------------------------------------

-- Imports start on the server, which checks the emails and the job.
drop policy "Members can start imports" on public.import_jobs;
revoke insert on table public.import_jobs from authenticated;
revoke insert (workspace_id, job_id, source, total) on table public.import_jobs from authenticated;

-- CV files: only the server adds them or says whether they're clean. People
-- see the details, but not the text or the place in the storage.
drop policy "Members can add CV files" on public.cv_files;
drop policy "Members can delete their CV files" on public.cv_files;
revoke all on table public.cv_files from authenticated;
grant select (id, workspace_id, candidate_id, file_name, file_type, size_bytes, source, inbox_message_id, scanned,
  scan_status, virus_scanned_at, created_at) on table public.cv_files to authenticated;

-- People: added with their CV, and deleted together with their files.
drop policy "Members can add candidates" on public.candidates;
drop policy "Members can delete their candidates" on public.candidates;
revoke insert, delete on table public.candidates from authenticated;

-- A workspace is deleted after its files.
drop policy "Admins can delete their workspace" on public.workspaces;
revoke delete on table public.workspaces from authenticated;

-- Files open only through short-lived links the server makes, so nobody can
-- open one that hasn't been scanned. The bucket has no rules left, which
-- means no direct access at all.
drop policy "Members can read their workspace's CV files" on storage.objects;
drop policy "Members can upload CV files to their workspace" on storage.objects;
drop policy "Members can delete their workspace's CV files" on storage.objects;

-- ---------------------------------------------------------------------------
-- Starting an import or an upload
-- ---------------------------------------------------------------------------

-- Everything that changes the import list of one company waits its turn.
create function private.lock_imports(p_workspace uuid)
returns void
language sql
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended('imports:' || p_workspace::text, 0));
$$;

create function public.start_inbox_import(p_workspace uuid, p_user uuid, p_job uuid, p_emails uuid[])
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_import uuid;
  v_total integer;
begin
  perform private.lock_imports(p_workspace);
  if not exists (
    select 1 from public.jobs j where j.workspace_id = p_workspace and j.id = p_job and j.status = 'open'
  ) then
    return jsonb_build_object('answer', 'no-job');
  end if;

  -- A last try that didn't work isn't shown any more once a new one starts.
  update public.inbox_messages m
  set outcome = null, file_problems = '[]'
  where m.workspace_id = p_workspace and m.id = any (p_emails) and m.outcome in ('failed', 'gone');

  insert into public.import_jobs (workspace_id, job_id, source, status, started_by)
  values (p_workspace, p_job, 'inbox', 'running', p_user)
  returning id into v_import;

  -- Emails that are already imported, or in a running import, are left out.
  insert into public.import_items (workspace_id, import_id, inbox_message_id, position)
  select p_workspace, v_import, m.id, min(e.n)
  from unnest(p_emails) with ordinality as e (id, n)
  join public.inbox_messages m on m.workspace_id = p_workspace and m.id = e.id
  where m.removed_at is null
    and m.outcome is null
    and jsonb_array_length(m.attachments) > 0
  group by m.id
  on conflict do nothing;
  get diagnostics v_total = row_count;

  if v_total = 0 then
    delete from public.import_jobs where workspace_id = p_workspace and id = v_import;
    return jsonb_build_object('answer', 'nothing');
  end if;
  update public.import_jobs set total = v_total where workspace_id = p_workspace and id = v_import;
  return jsonb_build_object('answer', 'started', 'import', v_import, 'total', v_total);
end;
$$;

-- p_job is empty for "Don't add to a job yet". Gives back one id for each
-- file, in the same order. The file goes to <workspace>/uploads/<id>.
create function public.start_upload(p_workspace uuid, p_user uuid, p_job uuid, p_files text[])
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_import uuid;
  v_items uuid[];
begin
  perform private.lock_imports(p_workspace);
  if p_job is not null and not exists (
    select 1 from public.jobs j where j.workspace_id = p_workspace and j.id = p_job and j.status = 'open'
  ) then
    return jsonb_build_object('answer', 'no-job');
  end if;
  if (
    select count(*) from public.import_items i
    join public.import_jobs j on j.workspace_id = p_workspace and j.id = i.import_id
    where i.workspace_id = p_workspace and i.file_name is not null
      and (i.status in ('waiting', 'working') or (i.status = 'uploading' and j.sending_until > now()))
  ) + cardinality(p_files) > 300 then
    return jsonb_build_object('answer', 'too-many');
  end if;

  insert into public.import_jobs (workspace_id, job_id, source, status, total, started_by, sending_until)
  values (p_workspace, p_job, 'upload', 'running', cardinality(p_files), p_user, now() + interval '2 minutes')
  returning id into v_import;

  with added as (
    insert into public.import_items (workspace_id, import_id, file_name, position, status)
    select p_workspace, v_import, f.name, f.n, 'uploading'
    from unnest(p_files) with ordinality as f (name, n)
    returning id, position
  )
  select array_agg(a.id order by a.position) into v_items from added a;
  return jsonb_build_object('answer', 'started', 'import', v_import, 'items', to_jsonb(v_items));
end;
$$;

-- ---------------------------------------------------------------------------
-- Working through the list
-- ---------------------------------------------------------------------------

-- Marks lines as done with what happened. An email's line in the Inbox says the same.
create function private.end_import_items(p_workspace uuid, p_items uuid[], p_outcome text)
returns void
language sql
set search_path = ''
as $$
  with ended as (
    update public.import_items i
    set status = 'done', outcome = p_outcome, ticket = null, work_until = null, finished_at = now()
    where i.workspace_id = p_workspace and i.id = any (p_items)
    returning i.inbox_message_id
  )
  update public.inbox_messages m
  set outcome = p_outcome
  from ended e
  where m.workspace_id = p_workspace and m.id = e.inbox_message_id;
$$;

-- An import with nothing left to do is finished. Files that are on their way
-- keep it open only while the page that sends them is.
create function private.finish_imports(p_workspace uuid)
returns void
language sql
set search_path = ''
as $$
  update public.import_jobs j
  set status = case when j.status = 'cancelled' then 'cancelled' else 'done' end,
      done = (select count(*) from public.import_items i
        where i.workspace_id = p_workspace and i.import_id = j.id and i.outcome in ('imported', 'merged', 'same-file')),
      failed = (select count(*) from public.import_items i
        where i.workspace_id = p_workspace and i.import_id = j.id and i.status = 'done'
          and i.outcome not in ('imported', 'merged', 'same-file')),
      held_for = null,
      held_until = null,
      finished_at = now()
  where j.workspace_id = p_workspace
    and j.finished_at is null
    and not exists (
      select 1 from public.import_items i
      where i.workspace_id = p_workspace and i.import_id = j.id
        and (i.status in ('waiting', 'working') or (i.status = 'uploading' and j.sending_until > now()))
    );
$$;

-- Gives the next few lines to whoever asks, and nobody else. Only one group
-- runs at a time for each company, so two tabs share the work instead of
-- doing it twice. p_sending holds the uploads the asking page is busy with.
-- p_now is for the "Try again" button.
create function public.claim_import_items(
  p_workspace uuid,
  p_most integer,
  p_seconds integer,
  p_sending uuid[],
  p_now boolean
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_ticket uuid := gen_random_uuid();
  v_items jsonb;
  v_lost uuid[];
  v_held public.import_jobs;
begin
  perform private.lock_imports(p_workspace);

  update public.import_jobs j
  set sending_until = now() + interval '2 minutes'
  where j.workspace_id = p_workspace and j.id = any (p_sending) and j.finished_at is null;

  -- Uploaded files that have arrived. The storage says so, not the browser.
  update public.import_items i
  set status = 'waiting'
  where i.workspace_id = p_workspace
    and i.status = 'uploading'
    and exists (
      select 1 from storage.objects o
      where o.bucket_id = 'cv-files' and o.name = p_workspace::text || '/uploads/' || i.id::text
    );
  -- One that arrived after its page was closed opens its import again.
  update public.import_jobs j
  set status = 'running', finished_at = null
  where j.workspace_id = p_workspace and j.status = 'done'
    and exists (
      select 1 from public.import_items i
      where i.workspace_id = p_workspace and i.import_id = j.id and i.status = 'waiting'
    );

  -- Work that was cut off, for example by a crash, is tried again. A CV that
  -- fails three times is marked, so it can't hold up the others.
  select array_agg(i.id) into v_lost
  from public.import_items i
  where i.workspace_id = p_workspace and i.status = 'working' and i.work_until < now() and i.attempts >= 3;
  if v_lost is not null then
    perform private.end_import_items(p_workspace, v_lost, 'failed');
  end if;
  update public.import_items i
  set status = 'waiting', ticket = null, work_until = null
  where i.workspace_id = p_workspace and i.status = 'working' and i.work_until < now();
  -- What was being worked on when someone pressed Cancel doesn't start again.
  update public.import_items i
  set status = 'cancelled', finished_at = now()
  from public.import_jobs j
  where i.workspace_id = p_workspace and i.status = 'waiting'
    and j.workspace_id = p_workspace and j.id = i.import_id and j.status = 'cancelled';
  -- Nor does an email that was deleted from the Inbox while it waited.
  update public.import_items i
  set status = 'cancelled', finished_at = now()
  from public.inbox_messages m
  where i.workspace_id = p_workspace and i.status = 'waiting'
    and m.workspace_id = p_workspace and m.id = i.inbox_message_id and m.removed_at is not null;

  perform private.finish_imports(p_workspace);

  if exists (select 1 from public.import_items i where i.workspace_id = p_workspace and i.status = 'working') then
    return jsonb_build_object('answer', 'busy');
  end if;

  if p_now then
    update public.import_jobs set held_for = null, held_until = null
    where workspace_id = p_workspace and finished_at is null and held_until is not null;
  end if;

  with next as (
    select i.id
    from public.import_items i
    join public.import_jobs j on j.workspace_id = p_workspace and j.id = i.import_id
    where i.workspace_id = p_workspace
      and i.status = 'waiting'
      and (j.held_until is null or j.held_until <= now())
    order by j.created_at, i.attempts, i.position
    limit p_most
  ),
  taken as (
    update public.import_items i
    set status = 'working', ticket = v_ticket, attempts = i.attempts + 1,
        work_until = now() + make_interval(secs => p_seconds)
    from next
    where i.workspace_id = p_workspace and i.id = next.id
    returning i.*
  )
  select jsonb_agg(jsonb_build_object(
    'id', t.id,
    'source', case when t.file_name is null then 'inbox' else 'upload' end,
    'file_name', t.file_name,
    'attempts', t.attempts,
    'email', case when m.id is null then null else jsonb_build_object(
      'id', m.id, 'uid', m.imap_uid, 'uid_validity', m.uid_validity::text, 'fingerprint', m.fingerprint
    ) end
  ) order by t.position)
  into v_items
  from taken t
  left join public.inbox_messages m on m.workspace_id = p_workspace and m.id = t.inbox_message_id;

  if v_items is not null then
    return jsonb_build_object('answer', 'work', 'ticket', v_ticket, 'items', v_items);
  end if;

  select j.* into v_held
  from public.import_jobs j
  where j.workspace_id = p_workspace and j.finished_at is null and j.held_until > now()
  order by j.held_until
  limit 1;
  if found then
    return jsonb_build_object('answer', 'held', 'reason', v_held.held_for,
      'seconds', ceil(extract(epoch from v_held.held_until - now())));
  end if;
  return jsonb_build_object('answer', 'idle');
end;
$$;

-- Puts lines back in the list. p_failed counts it as a try, and the third try
-- is the last. p_hold makes every import of that kind wait a while: the mail
-- server or the virus scanner isn't answering, and that isn't the CV's fault.
create function public.release_import_items(
  p_workspace uuid,
  p_ticket uuid,
  p_items uuid[],
  p_failed boolean,
  p_hold text,
  p_hold_seconds integer
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_last uuid[];
begin
  perform private.lock_imports(p_workspace);
  if p_failed then
    select array_agg(i.id) into v_last
    from public.import_items i
    where i.workspace_id = p_workspace and i.id = any (p_items) and i.ticket = p_ticket
      and i.status = 'working' and i.attempts >= 3;
    if v_last is not null then
      perform private.end_import_items(p_workspace, v_last, 'failed');
    end if;
  end if;
  update public.import_items i
  set status = 'waiting', ticket = null, work_until = null,
      attempts = case when p_failed then i.attempts else greatest(i.attempts - 1, 0) end
  where i.workspace_id = p_workspace and i.id = any (p_items) and i.ticket = p_ticket and i.status = 'working';

  if p_hold is not null then
    update public.import_jobs j
    set held_for = p_hold, held_until = now() + make_interval(secs => p_hold_seconds)
    where j.workspace_id = p_workspace
      and j.finished_at is null
      and (j.source = 'inbox' or p_hold not in ('mail', 'password'));
  end if;
  perform private.finish_imports(p_workspace);
end;
$$;

-- People who may be the same as the one on a CV: the same address, the same
-- phone, or the very same file. The server compares the names.
create function private.people_like(p_workspace uuid, p_email text, p_phone text, p_sha256 text[])
returns setof uuid
language sql
stable
set search_path = ''
as $$
  select c.id from public.candidates c
  where c.workspace_id = p_workspace and c.email is not null and lower(c.email) = lower(p_email)
  union
  select c.id from public.candidates c
  where c.workspace_id = p_workspace and c.phone is not null
    and length(regexp_replace(p_phone, '\D', '', 'g')) >= 8
    and right(regexp_replace(c.phone, '\D', '', 'g'), 10) = right(regexp_replace(p_phone, '\D', '', 'g'), 10)
  union
  select f.candidate_id from public.cv_files f
  where f.workspace_id = p_workspace and f.sha256 = any (p_sha256);
$$;

create function public.find_people_like(p_workspace uuid, p_email text, p_phone text, p_sha256 text[])
returns table (id uuid, full_name text, email text, phone text, details_from text, same_file boolean)
language sql
stable
security invoker
set search_path = ''
as $$
  select c.id, c.full_name, c.email, c.phone, c.details_from,
    exists (
      select 1 from public.cv_files f
      where f.workspace_id = p_workspace and f.candidate_id = c.id and f.sha256 = any (p_sha256)
    )
  from public.candidates c
  where c.workspace_id = p_workspace
    and c.id in (select private.people_like(p_workspace, p_email, p_phone, p_sha256))
  order by c.created_at, c.id;
$$;

-- Saves everything about one email or uploaded file in one step: the people,
-- their CV files, their place in the job, and what happened. Either all of it
-- is saved or nothing.
--
-- For each person the server sends who it compared them with ("seen"). If
-- someone new with the same address, phone or file was added in the meantime,
-- nothing is saved and the server looks again. So two CVs of one person that
-- are read at the same moment still end up with one person.
create function public.save_cvs(
  p_workspace uuid,
  p_item uuid,
  p_ticket uuid,
  p_outcome text,
  p_people jsonb,
  p_file_problems jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item public.import_items;
  v_import public.import_jobs;
  v_job uuid;
  p record;
  v_person uuid;
  v_first uuid;
  v_new integer := 0;
  v_outcome text := p_outcome;
begin
  -- The same order everywhere: first the list, then the people.
  perform private.lock_imports(p_workspace);

  select i.* into v_item from public.import_items i
  where i.workspace_id = p_workspace and i.id = p_item and i.ticket = p_ticket and i.status = 'working'
  for update;
  if not found then
    return jsonb_build_object('answer', 'gone');
  end if;
  select j.* into v_import from public.import_jobs j where j.workspace_id = p_workspace and j.id = v_item.import_id;
  -- The job may have been deleted since. Then they're only in All CVs.
  v_job := v_import.job_id;

  if exists (
    select 1
    from jsonb_to_recordset(p_people) as n (joins uuid, seen uuid[], email text, phone text, files jsonb)
    where exists (
        select 1
        from private.people_like(p_workspace, n.email, n.phone,
          array(select f ->> 'sha256' from jsonb_array_elements(n.files) as f)) as l (id)
        where l.id <> all (n.seen)
      )
      or (n.joins is not null and not exists (
        select 1 from public.candidates c where c.workspace_id = p_workspace and c.id = n.joins
      ))
  ) then
    return jsonb_build_object('answer', 'look-again');
  end if;

  for p in
    select n.*, row_number() over () as n
    from jsonb_to_recordset(p_people) as n (
      joins uuid, full_name text, email text, phone text, details_from text, shares_email boolean, scanned boolean,
      duplicates jsonb, files jsonb
    )
  loop
    if p.joins is null then
      insert into public.candidates (workspace_id, full_name, email, phone, details_from, shares_email, scanned)
      values (p_workspace, p.full_name, p.email, p.phone, p.details_from, p.shares_email, p.scanned)
      returning id into v_person;
      v_new := v_new + 1;
    else
      v_person := p.joins;
      update public.candidates c
      set last_active_at = now(),
          scanned = c.scanned or p.scanned,
          -- Details read from a CV replace ones guessed from the email.
          full_name = case when c.details_from <> 'cv' and p.details_from = 'cv' then p.full_name else c.full_name end,
          phone = case when c.details_from <> 'cv' and p.details_from = 'cv' then coalesce(p.phone, c.phone)
            else coalesce(c.phone, p.phone) end,
          email = coalesce(c.email, p.email),
          details_from = case when p.details_from = 'cv' then 'cv' else c.details_from end
      where c.workspace_id = p_workspace and c.id = v_person;
    end if;
    v_first := coalesce(v_first, v_person);

    insert into public.cv_files (workspace_id, candidate_id, storage_path, file_name, file_type, size_bytes, source,
      inbox_message_id, scanned, scan_status, virus_scanned_at, sha256, extracted_text, uploaded_by)
    select p_workspace, v_person, f.path, f.name, f.type, f.size,
      case when v_item.inbox_message_id is null then 'upload' else 'email' end,
      v_item.inbox_message_id, f.scanned, f.scan_status, case when f.scan_status = 'pending' then null else now() end,
      f.sha256, f.text, v_import.started_by
    from jsonb_to_recordset(p.files) as f (
      path text, name text, type text, size integer, scanned boolean, scan_status text, sha256 text, text text
    );

    if v_job is not null then
      insert into public.applications (workspace_id, job_id, candidate_id)
      values (p_workspace, v_job, v_person)
      on conflict (workspace_id, job_id, candidate_id) do nothing;
    end if;

    insert into public.possible_duplicates (workspace_id, candidate_id, other_id, reason)
    select p_workspace, least(v_person, d.id), greatest(v_person, d.id), d.reason
    from jsonb_to_recordset(p.duplicates) as d (id uuid, reason text)
    join public.candidates c on c.workspace_id = p_workspace and c.id = d.id
    where d.id <> v_person
    on conflict do nothing;
  end loop;

  update public.import_items i
  set status = 'done', outcome = v_outcome, candidate_id = v_first, new_people = v_new,
      file_problems = p_file_problems, ticket = null, work_until = null, finished_at = now()
  where i.workspace_id = p_workspace and i.id = p_item;

  if v_item.inbox_message_id is not null then
    update public.inbox_messages m
    set outcome = v_outcome,
        candidate_id = v_first,
        file_problems = p_file_problems,
        -- An imported email shows the job it was imported for.
        job_id = case when v_first is null then m.job_id else coalesce(v_job, m.job_id) end
    where m.workspace_id = p_workspace and m.id = v_item.inbox_message_id;
  end if;

  perform private.finish_imports(p_workspace);
  return jsonb_build_object('answer', 'saved', 'new_people', v_new);
end;
$$;

-- Stops these imports after the CVs being read right now. What's done stays.
-- Gives back the uploaded files that aren't needed any more.
create function public.cancel_imports(p_workspace uuid, p_imports uuid[])
returns setof text
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.lock_imports(p_workspace);
  update public.import_jobs j
  set status = 'cancelled', held_for = null, held_until = null
  where j.workspace_id = p_workspace and j.id = any (p_imports) and j.finished_at is null;

  return query
  with stopped as (
    update public.import_items i
    set status = 'cancelled', finished_at = now()
    from public.import_jobs j
    where i.workspace_id = p_workspace and i.import_id = any (p_imports) and i.status in ('uploading', 'waiting')
      and j.workspace_id = p_workspace and j.id = i.import_id and j.status = 'cancelled'
    returning i.id, i.file_name
  )
  select p_workspace::text || '/uploads/' || s.id::text from stopped s where s.file_name is not null;

  perform private.finish_imports(p_workspace);
end;
$$;

-- How far the running imports are, and how the ones in p_watch ended.
create function public.import_progress(p_workspace uuid, p_watch uuid[])
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', j.id,
    'source', j.source,
    'jobId', j.job_id,
    'state', case when j.finished_at is null then 'running' else j.status end,
    'cancelled', j.status = 'cancelled',
    'heldFor', case when j.finished_at is null and j.held_until > now() then j.held_for end,
    'total', c.total,
    'uploading', c.uploading,
    'finished', c.finished,
    'stopped', c.stopped,
    'newPeople', c.new_people,
    'counts', c.counts,
    'joined', c.joined,
    'problems', c.problems
  ) order by j.created_at), '[]')
  from public.import_jobs j
  cross join lateral (
    select
      count(*) as total,
      count(*) filter (where i.status = 'uploading') as uploading,
      count(*) filter (where i.status = 'done') as finished,
      count(*) filter (where i.status = 'cancelled') as stopped,
      coalesce(sum(i.new_people), 0) as new_people,
      (select coalesce(jsonb_object_agg(o.outcome, o.n), '{}') from (
        select x.outcome, count(*) as n from public.import_items x
        where x.workspace_id = p_workspace and x.import_id = j.id and x.outcome is not null
        group by x.outcome
      ) o) as counts,
      -- Names of people who sent another CV.
      (select coalesce(jsonb_agg(distinct p.full_name), '[]')
        from public.import_items x
        join public.candidates p on p.workspace_id = p_workspace and p.id = x.candidate_id
        where x.workspace_id = p_workspace and x.import_id = j.id and x.outcome = 'merged') as joined,
      (select coalesce(jsonb_agg(f.problem), '[]') from (
        select f.problem from public.import_items x
        cross join lateral jsonb_array_elements(x.file_problems) as f (problem)
        where x.workspace_id = p_workspace and x.import_id = j.id
        order by x.position
        limit 100
      ) f) as problems
    from public.import_items i
    where i.workspace_id = p_workspace and i.import_id = j.id
  ) c
  where j.workspace_id = p_workspace
    and (j.finished_at is null or j.id = any (p_watch));
$$;

-- Runs when someone opens the app. Uploads that were never finished go after
-- a day, and so do finished lines of the import list. Gives back how many
-- uploads that were, and the stored files that belong to nobody, for the
-- server to delete.
create function public.tidy_imports(p_workspace uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_removed integer;
begin
  perform private.lock_imports(p_workspace);
  delete from public.import_items i
  where i.workspace_id = p_workspace
    and i.file_name is not null
    and i.status in ('uploading', 'waiting')
    and i.created_at < now() - interval '1 day';
  get diagnostics v_removed = row_count;
  perform private.finish_imports(p_workspace);
  delete from public.import_items i
  using public.import_jobs j
  where i.workspace_id = p_workspace
    and j.workspace_id = p_workspace and j.id = i.import_id
    and j.finished_at < now() - interval '1 day';

  return jsonb_build_object('removed', v_removed, 'files', (
    select coalesce(jsonb_agg(l.name), '[]') from (
      select o.name
      from storage.objects o
      where o.bucket_id = 'cv-files'
        and o.name like p_workspace::text || '/%'
        and o.created_at < now() - interval '1 day'
        and not exists (select 1 from public.cv_files f where f.storage_path = o.name)
        and not exists (
          select 1 from public.import_items i
          where i.workspace_id = p_workspace and i.status = 'working'
            and o.name like p_workspace::text || '/%/' || i.id::text || '%'
        )
      limit 1000
    ) l
  ));
end;
$$;

-- The company's own email addresses: the connected inbox and the ones the
-- team logs in with. They're never taken for a candidate's.
create function private.team_emails(p_workspace uuid)
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select u.email::text
  from public.members m
  join auth.users u on u.id = m.user_id
  where m.workspace_id = p_workspace and u.email is not null;
$$;

create function public.our_addresses(p_workspace uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'inbox', (select c.email from public.email_connections c where c.workspace_id = p_workspace),
    'members', (select coalesce(jsonb_agg(t.email), '[]') from private.team_emails(p_workspace) as t (email))
  );
$$;

-- ---------------------------------------------------------------------------
-- Deleting people, and a whole workspace
-- ---------------------------------------------------------------------------

-- Where the files of these people are stored.
create function public.files_of_people(p_workspace uuid, p_people uuid[])
returns setof text
language sql
stable
security invoker
set search_path = ''
as $$
  select f.storage_path from public.cv_files f
  where f.workspace_id = p_workspace and f.candidate_id = any (p_people);
$$;

-- Deletes people for good, after the server deleted their files. p_removed is
-- what it deleted: if a new CV came in meanwhile, nothing happens and the
-- server looks again. Their emails leave the Inbox too. Only the fingerprint
-- stays, so they don't come back at the next check.
create function public.delete_people(p_workspace uuid, p_user uuid, p_people uuid[], p_removed text[])
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  perform private.lock_imports(p_workspace);
  if exists (
    select 1 from public.cv_files f
    where f.workspace_id = p_workspace and f.candidate_id = any (p_people) and f.storage_path <> all (p_removed)
  ) then
    return jsonb_build_object('answer', 'look-again');
  end if;

  with theirs as (
    select m.id,
      -- An agency may send several people in one email. Someone else from it may stay.
      (select f.candidate_id from public.cv_files f
        where f.workspace_id = p_workspace and f.inbox_message_id = m.id and f.candidate_id <> all (p_people)
        order by f.created_at limit 1) as stays,
      array(select f.file_name from public.cv_files f
        where f.workspace_id = p_workspace and f.inbox_message_id = m.id and f.candidate_id = any (p_people)) as names
    from public.inbox_messages m
    where m.workspace_id = p_workspace
      and (m.candidate_id = any (p_people) or exists (
        select 1 from public.cv_files f
        where f.workspace_id = p_workspace and f.inbox_message_id = m.id and f.candidate_id = any (p_people)
      ))
  )
  update public.inbox_messages m
  set candidate_id = t.stays,
      attachments = case when t.stays is null then '[]' else (
        select coalesce(jsonb_agg(a.file), '[]') from jsonb_array_elements(m.attachments) as a (file)
        where a.file ->> 'name' <> all (t.names)
      ) end,
      file_problems = case when t.stays is null then '[]' else m.file_problems end,
      from_name = case when t.stays is null then null else m.from_name end,
      from_email = case when t.stays is null then '' else m.from_email end,
      subject = case when t.stays is null then '' else m.subject end,
      job_id = case when t.stays is null then null else m.job_id end,
      match = case when t.stays is null then null else m.match end,
      matched_in = case when t.stays is null then null else m.matched_in end,
      imap_uid = case when t.stays is null then null else m.imap_uid end,
      uid_validity = case when t.stays is null then null else m.uid_validity end,
      removed_at = case when t.stays is null then coalesce(m.removed_at, now()) else m.removed_at end
  from theirs t
  where m.workspace_id = p_workspace and m.id = t.id;

  -- The name of an uploaded file often holds the person's name.
  update public.import_items i
  set file_name = case when i.file_name is null then null else '' end, file_problems = '[]'
  where i.workspace_id = p_workspace and i.candidate_id = any (p_people);

  -- Their files' records, jobs, scores and sent emails go with them.
  with gone as (
    delete from public.candidates c
    where c.workspace_id = p_workspace and c.id = any (p_people)
    returning c.id
  ),
  noted as (
    insert into public.activity_log (workspace_id, actor_id, action, target_type, target_id)
    select p_workspace, p_user, 'candidate.deleted', 'candidate', g.id from gone g
    returning 1
  )
  select count(*) into v_deleted from noted;
  return jsonb_build_object('answer', 'deleted', 'count', v_deleted);
end;
$$;

-- Every stored file of a workspace, at most 1,000 at a time.
create function public.files_of_workspace(p_workspace uuid)
returns setof text
language sql
stable
security invoker
set search_path = ''
as $$
  select o.name from storage.objects o
  where o.bucket_id = 'cv-files' and o.name like p_workspace::text || '/%'
  order by o.name
  limit 1000;
$$;

-- Deletes a workspace with everything in it, for one of its admins. The
-- server deletes its files first.
create function public.delete_workspace(p_workspace uuid, p_user uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.members m where m.workspace_id = p_workspace and m.user_id = p_user and m.role = 'admin'
  ) then
    return false;
  end if;
  delete from public.workspaces w where w.id = p_workspace;
  return found;
end;
$$;

-- ---------------------------------------------------------------------------
-- Only the server's secret key can call any of these
-- ---------------------------------------------------------------------------

revoke all on function private.lock_imports(uuid) from public, anon, authenticated, service_role;
revoke all on function private.end_import_items(uuid, uuid[], text) from public, anon, authenticated, service_role;
revoke all on function private.finish_imports(uuid) from public, anon, authenticated, service_role;
revoke all on function private.people_like(uuid, text, text, text[]) from public, anon, authenticated, service_role;
revoke all on function public.start_inbox_import(uuid, uuid, uuid, uuid[]) from public, anon, authenticated, service_role;
revoke all on function public.start_upload(uuid, uuid, uuid, text[]) from public, anon, authenticated, service_role;
revoke all on function public.claim_import_items(uuid, integer, integer, uuid[], boolean) from public, anon, authenticated, service_role;
revoke all on function public.release_import_items(uuid, uuid, uuid[], boolean, text, integer)
  from public, anon, authenticated, service_role;
revoke all on function public.find_people_like(uuid, text, text, text[]) from public, anon, authenticated, service_role;
revoke all on function public.save_cvs(uuid, uuid, uuid, text, jsonb, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.cancel_imports(uuid, uuid[]) from public, anon, authenticated, service_role;
revoke all on function public.import_progress(uuid, uuid[]) from public, anon, authenticated, service_role;
revoke all on function public.tidy_imports(uuid) from public, anon, authenticated, service_role;
revoke all on function private.team_emails(uuid) from public, anon, authenticated, service_role;
revoke all on function public.our_addresses(uuid) from public, anon, authenticated, service_role;
revoke all on function public.files_of_people(uuid, uuid[]) from public, anon, authenticated, service_role;
revoke all on function public.delete_people(uuid, uuid, uuid[], text[]) from public, anon, authenticated, service_role;
revoke all on function public.files_of_workspace(uuid) from public, anon, authenticated, service_role;
revoke all on function public.delete_workspace(uuid, uuid) from public, anon, authenticated, service_role;

grant execute on function private.lock_imports(uuid) to service_role;
grant execute on function private.end_import_items(uuid, uuid[], text) to service_role;
grant execute on function private.finish_imports(uuid) to service_role;
grant execute on function private.people_like(uuid, text, text, text[]) to service_role;
grant execute on function public.start_inbox_import(uuid, uuid, uuid, uuid[]) to service_role;
grant execute on function public.start_upload(uuid, uuid, uuid, text[]) to service_role;
grant execute on function public.claim_import_items(uuid, integer, integer, uuid[], boolean) to service_role;
grant execute on function public.release_import_items(uuid, uuid, uuid[], boolean, text, integer) to service_role;
grant execute on function public.find_people_like(uuid, text, text, text[]) to service_role;
grant execute on function public.save_cvs(uuid, uuid, uuid, text, jsonb, jsonb) to service_role;
grant execute on function public.cancel_imports(uuid, uuid[]) to service_role;
grant execute on function public.import_progress(uuid, uuid[]) to service_role;
grant execute on function public.tidy_imports(uuid) to service_role;
grant execute on function private.team_emails(uuid) to service_role;
grant execute on function public.our_addresses(uuid) to service_role;
grant execute on function public.files_of_people(uuid, uuid[]) to service_role;
grant execute on function public.delete_people(uuid, uuid, uuid[], text[]) to service_role;
grant execute on function public.files_of_workspace(uuid) to service_role;
grant execute on function public.delete_workspace(uuid, uuid) to service_role;

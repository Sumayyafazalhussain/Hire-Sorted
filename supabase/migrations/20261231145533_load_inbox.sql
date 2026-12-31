-- ---------------------------------------------------------------------------
-- Connecting the real inbox and loading its emails
--
-- The earlier migrations stay as they were. This one adds:
--   * only ports 993 (reading) and 465 or 587 (sending), whoever asks
--   * what each check needs to remember, so nothing is loaded twice
--   * a fingerprint for each email, so the database refuses a second copy
--   * the functions the server uses while checking. Only the server's secret
--     key can call those. People and visitors can't.
--
-- It also removes the empty column that was meant for an email's text, so
-- the text can never be stored.
-- ---------------------------------------------------------------------------

-- Nothing has been loaded yet, so the columns below hold nothing. Stop if
-- that's ever not true, rather than lose something.
do $$
begin
  if exists (select 1 from public.inbox_messages) then
    raise exception 'inbox_messages already has emails, so its columns can''t be replaced.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- email_connections: safe ports, and how far the inbox has been read
-- ---------------------------------------------------------------------------

alter table public.email_connections
  add constraint email_connections_reading_port check (imap_port = 993),
  add constraint email_connections_sending_port check (smtp_port in (465, 587)),
  -- New each time an inbox is connected. A check that started before someone
  -- disconnected carries the old one, so it can't save anything afterwards.
  add column connection_id uuid not null default gen_random_uuid(),
  -- The mail server's numbering, and the last email number that was read. If
  -- the server starts its numbering again, uid_validity changes.
  add column uid_validity bigint,
  add column last_uid bigint,
  -- When the last 90 days were last looked at from the start.
  add column full_look_at timestamptz,
  -- Set only when that look stopped at 500 emails: older ones weren't read.
  add column checked_back_to timestamptz,
  -- How many emails with a PDF or Word file weren't added, because nothing
  -- said the file is a CV. Only the number is kept, nothing about them.
  add column skipped_files integer not null default 0 check (skipped_files >= 0),
  add column check_started_at timestamptz,
  add column check_ended_at timestamptz;

comment on column public.email_connections.skipped_files is
  'How many emails with files weren''t added. Nothing else about them is stored.';

-- ---------------------------------------------------------------------------
-- inbox_messages: a fingerprint instead of the email's own id, and no text
-- ---------------------------------------------------------------------------

alter table public.inbox_messages
  drop column body_text,
  drop column message_id,
  -- The inbox it came from, so another inbox's emails never mix with these.
  add column mailbox text not null check (char_length(mailbox) between 3 and 320),
  -- Made from the inbox, the email's own id, its sender and its date. It says
  -- nothing about the email by itself, and stays the same if the mail server
  -- numbers its emails again.
  add column fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
  -- imap_uid only means something together with the numbering it came from.
  add column uid_validity bigint,
  -- Where the job was found. A match from the email's text is looked at again
  -- on the next check, because the text isn't stored.
  add column matched_in text check (matched_in in ('subject', 'file', 'text')),
  add constraint inbox_messages_fingerprint_key unique (workspace_id, fingerprint);

comment on table public.inbox_messages is
  'Emails that look like job applications: sender, subject, date and attachment names. Never their text.';

-- ---------------------------------------------------------------------------
-- Disconnecting, and connecting a different inbox
-- ---------------------------------------------------------------------------

-- Disconnecting removes the loaded emails. An email HR deleted, or already
-- imported, keeps only its fingerprint, so connecting the same inbox again
-- doesn't bring it back as new.
create function private.forget_inbox_emails()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.inbox_messages
  where workspace_id = old.workspace_id
    and removed_at is null
    and outcome is null;

  update public.inbox_messages
  set from_name = null,
      from_email = '',
      subject = '',
      attachments = '[]',
      imap_uid = null,
      uid_validity = null
  where workspace_id = old.workspace_id;
  return old;
end;
$$;

create trigger forget_inbox_emails
  after delete on public.email_connections
  for each row execute function private.forget_inbox_emails();

-- A different address starts fresh: everything from the old inbox goes.
-- Candidates already imported from it stay.
create function private.start_inbox_fresh()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.email is distinct from old.email then
    delete from public.inbox_messages
    where workspace_id = new.workspace_id
      and mailbox <> new.email;
  end if;

  if tg_op = 'UPDATE' and (new.email is distinct from old.email or new.imap_host is distinct from old.imap_host) then
    new.connection_id := gen_random_uuid();
    new.uid_validity := null;
    new.last_uid := null;
    new.full_look_at := null;
    new.checked_back_to := null;
    new.skipped_files := 0;
    new.check_started_at := null;
    new.check_ended_at := null;
  end if;
  return new;
end;
$$;

create trigger start_inbox_fresh
  before insert or update of email, imap_host on public.email_connections
  for each row execute function private.start_inbox_fresh();

revoke all on function private.forget_inbox_emails() from public, anon, authenticated, service_role;
revoke all on function private.start_inbox_fresh() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- At most 10 connection tests in 15 minutes for each person, so the form
-- can't be used to guess the password of someone else's inbox
-- ---------------------------------------------------------------------------

create table private.connection_tests (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  tested_at timestamptz not null default now()
);

comment on table private.connection_tests is 'When each person tested an inbox connection in the last 15 minutes. No addresses or passwords.';

create index connection_tests_user_idx on private.connection_tests (user_id, tested_at);

-- No rules let anyone in: only the function below, which runs as the owner, uses it.
alter table private.connection_tests enable row level security;
revoke all on table private.connection_tests from public, anon, authenticated, service_role;

create function private.start_connection_test()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'Log in first.' using errcode = '42501';
  end if;
  -- One at a time for each person, so pressing fast can't slip past the limit.
  perform pg_advisory_xact_lock(hashtextextended('connection-test:' || v_user::text, 0));
  delete from private.connection_tests
  where user_id = v_user and tested_at < now() - interval '15 minutes';
  if (select count(*) from private.connection_tests where user_id = v_user) >= 10 then
    return false;
  end if;
  insert into private.connection_tests (user_id) values (v_user);
  return true;
end;
$$;

create function public.start_connection_test()
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.start_connection_test();
$$;

comment on function public.start_connection_test() is
  'Counts one connection test for the signed-in person. False when they have used 10 in 15 minutes.';

revoke all on function private.start_connection_test() from public, anon, authenticated, service_role;
revoke all on function public.start_connection_test() from public, anon, authenticated, service_role;
grant execute on function private.start_connection_test() to authenticated;
grant execute on function public.start_connection_test() to authenticated;

-- ---------------------------------------------------------------------------
-- What the server calls while checking an inbox (its secret key only)
-- ---------------------------------------------------------------------------

-- Starts a check, unless one is already running. p_auto is for opening the
-- Inbox screen: then nothing happens if the last check was under 5 minutes
-- ago, or if the mail server refused the password last time.
create function public.start_inbox_check(p_workspace uuid, p_auto boolean)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  c public.email_connections;
  v_full boolean;
begin
  select * into c from public.email_connections where workspace_id = p_workspace for update;
  if not found then
    return jsonb_build_object('answer', 'none');
  end if;
  -- A check takes under a minute. One that never ended was cut off.
  if c.check_ended_at is null and c.check_started_at > now() - interval '2 minutes' then
    return jsonb_build_object('answer', 'busy');
  end if;
  -- Connecting, or changing the password, clears both of these, so the next
  -- visit to the Inbox checks straight away.
  if p_auto
    and c.check_started_at > now() - interval '5 minutes'
    and (c.last_checked_at is not null or c.last_error is not null)
  then
    return jsonb_build_object('answer', 'fresh');
  end if;
  if p_auto and c.last_error = 'password' then
    return jsonb_build_object('answer', 'stopped');
  end if;

  -- Look at the last 90 days from the start the first time, and again after
  -- a job was added or changed: an older email may be for that job.
  v_full := c.last_uid is null
    or c.uid_validity is null
    or c.full_look_at is null
    or exists (
      select 1 from public.jobs j
      where j.workspace_id = p_workspace
        -- A job saved in the same moment as the last look may have been missed.
        and j.updated_at > c.full_look_at - interval '10 seconds'
    );

  update public.email_connections
  set check_started_at = now(), check_ended_at = null
  where workspace_id = p_workspace;

  return jsonb_build_object(
    'answer', 'started',
    'connection', c.connection_id,
    'email', c.email,
    'host', c.imap_host,
    'port', c.imap_port,
    'uid_validity', c.uid_validity,
    'last_uid', c.last_uid,
    'full', v_full
  );
end;
$$;

-- Saves one group of emails and how far the check got, in one step. Emails
-- with "keep" are saved. The others only change the match of an email that is
-- already saved, or count as skipped when they have a PDF or Word file.
create function public.save_inbox_emails(
  p_workspace uuid,
  p_connection uuid,
  p_uid_validity bigint,
  p_last_uid bigint,
  p_first boolean,
  p_back_to timestamptz,
  p_emails jsonb,
  p_unreadable integer default 0
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  c public.email_connections;
  v_added integer := 0;
  v_skipped integer := 0;
begin
  -- Locks the row, so disconnecting waits, or this finds it gone.
  select * into c from public.email_connections
  where workspace_id = p_workspace and connection_id = p_connection
  for update;
  if not found then
    return jsonb_build_object('saved', false, 'added', 0);
  end if;

  with sent as (
    select distinct on (e.fingerprint)
      e.*,
      (select j.id from public.jobs j where j.workspace_id = p_workspace and j.id = e.job_id) as found_job
    from jsonb_to_recordset(p_emails) as e (
      keep boolean, has_file boolean, fingerprint text, uid bigint, from_name text, from_email text, subject text,
      received_at timestamptz, attachments jsonb, job_id uuid, match text, matched_in text, problem text
    )
    order by e.fingerprint, e.uid desc
  ),
  saved as (
    insert into public.inbox_messages as m
      (workspace_id, mailbox, fingerprint, imap_uid, uid_validity, from_name, from_email, subject, received_at,
       attachments, job_id, match, matched_in, problem)
    select p_workspace, c.email, s.fingerprint, s.uid, p_uid_validity, s.from_name, s.from_email, s.subject, s.received_at,
      s.attachments, s.found_job, case when s.match = 'strong' and s.found_job is null then null else s.match end,
      s.matched_in, s.problem
    from sent s
    where s.keep
    on conflict (workspace_id, fingerprint) do update set
      imap_uid = excluded.imap_uid,
      uid_validity = excluded.uid_validity,
      from_name = excluded.from_name,
      from_email = excluded.from_email,
      subject = excluded.subject,
      attachments = excluded.attachments,
      -- An imported email keeps the job it was imported for.
      job_id = case when m.outcome is null then excluded.job_id else m.job_id end,
      match = case when m.outcome is null then excluded.match else m.match end,
      matched_in = case when m.outcome is null then excluded.matched_in else m.matched_in end,
      problem = case when m.outcome is null then excluded.problem else m.problem end
    -- An email HR deleted stays deleted.
    where m.removed_at is null
    returning (xmax = 0) as is_new
  )
  select count(*) filter (where is_new) into v_added from saved;

  with others as (
    select distinct on (e.fingerprint)
      e.*,
      (select j.id from public.jobs j where j.workspace_id = p_workspace and j.id = e.job_id) as found_job
    from jsonb_to_recordset(p_emails) as e (
      keep boolean, has_file boolean, fingerprint text, uid bigint, job_id uuid, match text, matched_in text
    )
    where not e.keep
    order by e.fingerprint, e.uid desc
  ),
  changed as (
    update public.inbox_messages m
    set imap_uid = o.uid,
        uid_validity = p_uid_validity,
        job_id = o.found_job,
        match = case when o.match = 'strong' and o.found_job is null then null else o.match end,
        matched_in = o.matched_in
    from others o
    where m.workspace_id = p_workspace
      and m.fingerprint = o.fingerprint
      and m.removed_at is null
      and m.outcome is null
    returning m.fingerprint
  )
  select count(*) into v_skipped
  from others o
  where o.has_file
    and not exists (
      select 1 from public.inbox_messages m
      where m.workspace_id = p_workspace and m.fingerprint = o.fingerprint
    );

  update public.email_connections
  set uid_validity = p_uid_validity,
      last_uid = case when p_first then p_last_uid else greatest(last_uid, p_last_uid) end,
      full_look_at = case when p_first then check_started_at else full_look_at end,
      checked_back_to = case
        when not p_first then checked_back_to
        when p_back_to is null then null
        -- An earlier look may have gone further back. Those emails were read.
        else least(p_back_to, coalesce(checked_back_to, p_back_to))
      end,
      skipped_files = case when p_first then 0 else skipped_files end + v_skipped + greatest(coalesce(p_unreadable, 0), 0)
  where workspace_id = p_workspace;

  return jsonb_build_object('saved', true, 'added', v_added);
end;
$$;

-- Ends a check. p_error is a short word such as 'password', or empty when it worked.
create function public.finish_inbox_check(p_workspace uuid, p_connection uuid, p_error text)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.email_connections
  set check_ended_at = now(),
      last_checked_at = case when p_error is null then now() else last_checked_at end,
      last_error = p_error
  where workspace_id = p_workspace
    and connection_id = p_connection;
$$;

-- For "Look at them": which of these fingerprints aren't saved, and the new
-- number of skipped emails. The fingerprints themselves aren't stored.
create function public.count_skipped_files(
  p_workspace uuid,
  p_connection uuid,
  p_fingerprints text[],
  p_unreadable integer default 0
)
returns setof text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_missing text[];
begin
  select coalesce(array_agg(distinct f), '{}') into v_missing
  from unnest(p_fingerprints) as f
  where not exists (
    select 1 from public.inbox_messages m
    where m.workspace_id = p_workspace and m.fingerprint = f
  );
  update public.email_connections
  set skipped_files = cardinality(v_missing) + greatest(coalesce(p_unreadable, 0), 0)
  where workspace_id = p_workspace
    and connection_id = p_connection;
  return query select unnest(v_missing);
end;
$$;

-- "Add to Inbox": saves one email HR chose from the skipped ones.
create function public.add_skipped_email(p_workspace uuid, p_connection uuid, p_uid_validity bigint, p_email jsonb)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  c public.email_connections;
  v_new uuid;
begin
  select * into c from public.email_connections
  where workspace_id = p_workspace and connection_id = p_connection
  for update;
  if not found then
    raise exception 'This inbox isn''t connected any more.' using errcode = 'P0002';
  end if;

  insert into public.inbox_messages
    (workspace_id, mailbox, fingerprint, imap_uid, uid_validity, from_name, from_email, subject, received_at,
     attachments, job_id, match, matched_in, problem)
  select p_workspace, c.email, e.fingerprint, e.uid, p_uid_validity, e.from_name, e.from_email, e.subject, e.received_at,
    e.attachments, j.id, case when e.match = 'strong' and j.id is null then null else e.match end, e.matched_in, e.problem
  from jsonb_to_record(p_email) as e (
    fingerprint text, uid bigint, from_name text, from_email text, subject text, received_at timestamptz,
    attachments jsonb, job_id uuid, match text, matched_in text, problem text
  )
  left join public.jobs j on j.workspace_id = p_workspace and j.id = e.job_id
  on conflict (workspace_id, fingerprint) do nothing
  returning id into v_new;

  if v_new is not null then
    update public.email_connections
    set skipped_files = greatest(skipped_files - 1, 0)
    where workspace_id = p_workspace;
  end if;
  return v_new is not null;
end;
$$;

-- Updates which job each email is for, after a job was added, changed, closed
-- or deleted. Emails HR deleted or imported are left alone.
create function public.update_inbox_matches(p_workspace uuid, p_matches jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.inbox_messages m
  set job_id = j.id,
      match = case when e.match = 'strong' and j.id is null then null else e.match end,
      matched_in = e.matched_in
  from jsonb_to_recordset(p_matches) as e (id uuid, job_id uuid, match text, matched_in text)
  left join public.jobs j on j.workspace_id = p_workspace and j.id = e.job_id
  where m.workspace_id = p_workspace
    and m.id = e.id
    and m.removed_at is null
    and m.outcome is null;
$$;

revoke all on function public.start_inbox_check(uuid, boolean) from public, anon, authenticated, service_role;
revoke all on function public.save_inbox_emails(uuid, uuid, bigint, bigint, boolean, timestamptz, jsonb, integer)
  from public, anon, authenticated, service_role;
revoke all on function public.finish_inbox_check(uuid, uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.count_skipped_files(uuid, uuid, text[], integer) from public, anon, authenticated, service_role;
revoke all on function public.add_skipped_email(uuid, uuid, bigint, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.update_inbox_matches(uuid, jsonb) from public, anon, authenticated, service_role;

grant execute on function public.start_inbox_check(uuid, boolean) to service_role;
grant execute on function public.save_inbox_emails(uuid, uuid, bigint, bigint, boolean, timestamptz, jsonb, integer)
  to service_role;
grant execute on function public.finish_inbox_check(uuid, uuid, text) to service_role;
grant execute on function public.count_skipped_files(uuid, uuid, text[], integer) to service_role;
grant execute on function public.add_skipped_email(uuid, uuid, bigint, jsonb) to service_role;
grant execute on function public.update_inbox_matches(uuid, jsonb) to service_role;

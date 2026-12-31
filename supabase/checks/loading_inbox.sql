-- HireSorted: check how emails from the inbox are saved.
--
-- Covers duplicates, deleted emails, a mail server that numbers its emails
-- again, a different inbox, disconnecting in the middle of a check, the count
-- of skipped emails, and who may call the server's functions.
--
-- Run it in the Supabase SQL editor (or with the MCP execute_sql tool) after
-- the migrations. The last step always stops with an error that lists the
-- results, which cancels every change the test made. Nothing is left in the
-- database.
--
-- The person and company are invented: Ayesha Siddiqui, admin of Chenab
-- Logistics.

begin;

create temp table test_results (
  n bigint generated always as identity,
  check_name text not null,
  passed boolean not null,
  detail text
) on commit drop;

create function pg_temp.record(p_check text, p_passed boolean, p_detail text default null)
returns void language sql security definer as $$
  insert into pg_temp.test_results (check_name, passed, detail)
  values (p_check, coalesce(p_passed, false), p_detail);
$$;

create function pg_temp.act_as(p_user uuid)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

create function pg_temp.act_as_server()
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  execute 'set local role service_role';
end;
$$;

create function pg_temp.act_as_test()
returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end;
$$;

-- One email as the server sends it. The letter makes its fingerprint.
create function pg_temp.email(p_letter text, p_uid bigint, p_keep boolean, p_file boolean, p_subject text,
  p_job uuid default null, p_match text default null)
returns jsonb language sql as $$
  select jsonb_build_object('fingerprint', repeat(p_letter, 64), 'uid', p_uid, 'keep', p_keep, 'has_file', p_file,
    'from_name', 'Hira Baig', 'from_email', 'hira.baig@example.com', 'subject', p_subject, 'received_at', now(),
    'attachments', '[{"name": "CV.pdf", "type": "pdf", "size": 1200}]'::jsonb,
    'job_id', p_job, 'match', p_match, 'matched_in', case when p_match is null then null else 'subject' end, 'problem', null);
$$;

insert into auth.users (id, email, aud, role) values
  ('a0000000-0000-4000-8000-00000000000a', 'ayesha@chenab-logistics.example', 'authenticated', 'authenticated');

-- ---------------------------------------------------------------------------
-- The checks
-- ---------------------------------------------------------------------------

do $$
declare
  ayesha uuid := 'a0000000-0000-4000-8000-00000000000a';
  ws uuid;
  job uuid := 'e0000000-0000-4000-8000-000000000001';
  con uuid;
  old_con uuid;
  r jsonb;
  c public.email_connections;
  v_text text;
  v_err text;
  v_err_2 text;
  n bigint;
  n_2 bigint;
  ok boolean;
begin
  perform pg_temp.act_as(ayesha);
  ws := public.create_workspace('Chenab Logistics', 'Logistics and transport', '51–200', 'Pakistan', 'Ayesha Siddiqui');
  perform public.save_job(ws, job, true, 'MERN-01', 'MERN Stack Developer', 'Lahore', 'Build our web apps.', 2, 4,
    '[{"label": "React", "kind": "must"}]');

  -- Ports
  begin
    perform public.connect_inbox(ws, 'careers@chenab-logistics.example', 'imap.gmail.com', 143, 'app-password');
  exception when others then v_err := sqlstate;
  end;
  begin
    perform public.connect_inbox(ws, 'careers@chenab-logistics.example', 'imap.gmail.com', 993, 'app-password', 'smtp.gmail.com', 25);
  exception when others then v_err_2 := sqlstate;
  end;
  perform pg_temp.record('Only port 993 is accepted for reading, and 465 or 587 for sending', v_err = '23514' and v_err_2 = '23514',
    format('%s / %s', v_err, v_err_2));

  perform public.connect_inbox(ws, ' Careers@Chenab-Logistics.example ', 'imap.gmail.com', 993, 'app-password');
  select connection_id into con from public.email_connections where workspace_id = ws;

  -- The first check
  perform pg_temp.act_as_server();
  r := public.start_inbox_check(ws, true);
  perform pg_temp.record('The first check looks at everything', r ->> 'answer' = 'started' and (r ->> 'full')::boolean
    and r ->> 'email' = 'careers@chenab-logistics.example' and not (r ? 'password'), r ->> 'answer');
  perform pg_temp.record('A second tab is told a check is running', public.start_inbox_check(ws, false) ->> 'answer' = 'busy');

  r := public.save_inbox_emails(ws, con, 7, 12, true, now() - interval '49 days', jsonb_build_array(
    pg_temp.email('a', 10, true, true, 'Application for MERN-01', job, 'strong'),
    pg_temp.email('b', 11, true, true, 'My CV', null, 'possible'),
    -- The same email twice in one group.
    pg_temp.email('b', 11, true, true, 'My CV', null, 'possible'),
    pg_temp.email('c', 12, false, true, 'Quarterly figures'),
    pg_temp.email('d', 9, false, false, 'Lunch on Friday?')));
  select count(*), string_agg(subject, ', ' order by subject) into n, v_text from public.inbox_messages where workspace_id = ws;
  perform pg_temp.record('Only the job applications are saved, once each', n = 2 and r ->> 'added' = '2' and v_text = 'Application for MERN-01, My CV',
    format('%s saved: %s.', n, v_text));
  select * into c from public.email_connections where workspace_id = ws;
  perform pg_temp.record('Only the number of skipped emails with files is kept', c.skipped_files = 1, format('%s skipped.', c.skipped_files));
  select count(*) into n from public.inbox_messages where fingerprint in (repeat('c', 64), repeat('d', 64));
  perform pg_temp.record('Nothing about the other emails is stored', n = 0
    and row_to_json(c)::text not like '%Quarterly%' and row_to_json(c)::text not like '%Lunch%');
  perform pg_temp.record('It remembers how far back it read', c.checked_back_to < now() - interval '48 days' and c.last_uid = 12);
  perform public.finish_inbox_check(ws, con, null);

  -- Checking again
  perform pg_temp.record('Opening the Inbox again within 5 minutes doesn''t check again', public.start_inbox_check(ws, true) ->> 'answer' = 'fresh');
  -- Time doesn't move inside one test, so put the look a minute after the job was saved.
  update public.email_connections set full_look_at = now() + interval '1 minute' where workspace_id = ws;
  r := public.start_inbox_check(ws, false);
  perform pg_temp.record('Pressing the button checks again, for new emails only', r ->> 'answer' = 'started' and not (r ->> 'full')::boolean and r ->> 'last_uid' = '12');
  r := public.save_inbox_emails(ws, con, 7, 14, false, null, jsonb_build_array(
    pg_temp.email('a', 10, true, true, 'Application for MERN-01', job, 'strong'),
    pg_temp.email('e', 14, true, true, 'CV attached', null, 'possible')));
  select count(*) into n from public.inbox_messages where workspace_id = ws;
  perform pg_temp.record('Loading the same email twice adds nothing', n = 3 and r ->> 'added' = '1', format('%s emails.', n));
  select last_uid, skipped_files into n, n_2 from public.email_connections where workspace_id = ws;
  perform pg_temp.record('The skipped count and the last email number carry on', n = 14 and n_2 = 1, format('%s, %s.', n, n_2));
  perform public.finish_inbox_check(ws, con, null);

  -- A copy can't get in past the function either
  v_err := null;
  begin
    insert into public.inbox_messages (workspace_id, mailbox, fingerprint, from_email, received_at)
    values (ws, 'careers@chenab-logistics.example', repeat('a', 64), 'x@example.com', now());
  exception when others then v_err := sqlstate;
  end;
  perform pg_temp.record('The database refuses a second copy', v_err = '23505', coalesce(v_err, 'It was saved.'));

  -- Deleting, then a new numbering
  perform pg_temp.act_as(ayesha);
  update public.inbox_messages set removed_at = now() where fingerprint = repeat('b', 64);
  perform pg_temp.act_as_server();
  perform public.start_inbox_check(ws, false);
  r := public.save_inbox_emails(ws, con, 8, 3, true, null, jsonb_build_array(
    pg_temp.email('a', 1, true, true, 'Application for MERN-01', job, 'strong'),
    pg_temp.email('b', 2, true, true, 'My CV', null, 'possible'),
    pg_temp.email('e', 3, true, true, 'CV attached', null, 'possible')));
  select count(*), count(*) filter (where removed_at is null) into n, n_2 from public.inbox_messages where workspace_id = ws;
  perform pg_temp.record('After a new numbering there are no copies, and a deleted email stays deleted', n = 3 and n_2 = 2 and r ->> 'added' = '0',
    format('%s emails, %s shown, %s added.', n, n_2, r ->> 'added'));
  select imap_uid, uid_validity into n, n_2 from public.inbox_messages where fingerprint = repeat('a', 64);
  perform pg_temp.record('The emails get their new numbers', n = 1 and n_2 = 8, format('%s in %s.', n, n_2));
  select * into c from public.email_connections where workspace_id = ws;
  perform pg_temp.record('The number of the last email starts again too', c.last_uid = 3 and c.uid_validity = 8 and c.skipped_files = 0 and c.checked_back_to is null);
  perform public.finish_inbox_check(ws, con, 'password');
  perform pg_temp.record('After a refused password, opening the Inbox doesn''t try again by itself',
    public.start_inbox_check(ws, true) ->> 'answer' in ('stopped', 'fresh'));
  update public.email_connections set check_started_at = now() - interval '1 hour', check_ended_at = now() - interval '1 hour' where workspace_id = ws;
  perform pg_temp.record('Not an hour later either', public.start_inbox_check(ws, true) ->> 'answer' = 'stopped');

  -- A check that was cut off
  update public.email_connections set last_error = null, check_started_at = now() - interval '3 minutes', check_ended_at = null where workspace_id = ws;
  perform pg_temp.record('A check that was cut off doesn''t block the next one', public.start_inbox_check(ws, false) ->> 'answer' = 'started');

  -- Skipped emails: counting again, then adding one
  select count(*) into n from public.count_skipped_files(ws, con, array[repeat('a', 64), repeat('b', 64), repeat('c', 64), repeat('f', 64)]);
  select skipped_files into n_2 from public.email_connections where workspace_id = ws;
  perform pg_temp.record('Saved and deleted emails aren''t in the skipped list', n = 2 and n_2 = 2, format('%s listed, %s counted.', n, n_2));
  ok := public.add_skipped_email(ws, con, 8, pg_temp.email('c', 5, true, true, 'Quarterly figures', null, 'possible'));
  select skipped_files into n_2 from public.email_connections where workspace_id = ws;
  perform pg_temp.record('“Add to Inbox” saves that one email and lowers the count', ok and n_2 = 1
    and exists (select 1 from public.inbox_messages where fingerprint = repeat('c', 64))
    and not exists (select 1 from public.inbox_messages where fingerprint = repeat('f', 64)), format('%s left.', n_2));
  ok := public.add_skipped_email(ws, con, 8, pg_temp.email('c', 5, true, true, 'Quarterly figures', null, 'possible'));
  select skipped_files into n_2 from public.email_connections where workspace_id = ws;
  perform pg_temp.record('Adding it twice changes nothing', not ok and n_2 = 1);
  r := public.save_inbox_emails(ws, con, 8, 5, true, null, jsonb_build_array(
    pg_temp.email('c', 5, false, true, 'Quarterly figures', job, 'strong'), pg_temp.email('f', 6, false, true, 'Rent')));
  select skipped_files into n from public.email_connections where workspace_id = ws;
  select match into v_text from public.inbox_messages where fingerprint = repeat('c', 64);
  perform pg_temp.record('Looking again counts it as added, and updates its job', n = 1 and v_text = 'strong', format('%s skipped, %s.', n, v_text));

  -- Matches after a job changed
  perform public.update_inbox_matches(ws, jsonb_build_array(
    jsonb_build_object('id', (select id from public.inbox_messages where fingerprint = repeat('e', 64)), 'job_id', job, 'match', 'strong', 'matched_in', 'subject'),
    jsonb_build_object('id', (select id from public.inbox_messages where fingerprint = repeat('a', 64)), 'job_id', gen_random_uuid(), 'match', 'strong', 'matched_in', 'subject')));
  select string_agg(coalesce(match, 'none') || ':' || (job_id is not null), ', ' order by fingerprint) into v_text
  from public.inbox_messages where fingerprint in (repeat('a', 64), repeat('e', 64));
  perform pg_temp.record('Matches change, and never point at a job that isn''t there', v_text = 'none:false, strong:true', v_text);

  -- Disconnecting while a check runs
  perform pg_temp.act_as(ayesha);
  delete from public.email_connections where workspace_id = ws;
  perform pg_temp.act_as_server();
  r := public.save_inbox_emails(ws, con, 8, 9, false, null, jsonb_build_array(pg_temp.email('f', 9, true, true, 'Late', null, 'possible')));
  perform public.finish_inbox_check(ws, con, null);
  select count(*), coalesce(string_agg(from_email || subject || coalesce(from_name, '') || attachments::text, ''), '') into n, v_text
  from public.inbox_messages where workspace_id = ws;
  perform pg_temp.record('Disconnecting removes the emails, and a running check can''t bring them back',
    r ->> 'saved' = 'false' and n = 1 and v_text = '[]', format('%s left, holding "%s".', n, v_text));
  perform pg_temp.act_as_test();
  select count(*) into n from private.secrets where workspace_id = ws;
  perform pg_temp.record('The password is deleted too', n = 0);

  -- The same inbox again
  perform pg_temp.act_as(ayesha);
  old_con := con;
  perform public.connect_inbox(ws, 'careers@chenab-logistics.example', 'imap.gmail.com', 993, 'app-password');
  select connection_id into con from public.email_connections where workspace_id = ws;
  perform pg_temp.act_as_server();
  r := public.start_inbox_check(ws, true);
  perform public.save_inbox_emails(ws, con, 8, 3, true, null, jsonb_build_array(
    pg_temp.email('a', 1, true, true, 'Application for MERN-01', job, 'strong'),
    pg_temp.email('b', 2, true, true, 'My CV', null, 'possible')));
  select count(*) filter (where removed_at is null) into n from public.inbox_messages where workspace_id = ws;
  select string_agg(subject, ',') into v_text from public.inbox_messages where fingerprint = repeat('b', 64);
  perform pg_temp.record('Connecting the same inbox again loads it fresh, without the deleted email', con <> old_con and (r ->> 'full')::boolean
    and n = 1 and v_text = '', format('%s shown.', n));

  -- A different inbox, without disconnecting first
  perform pg_temp.act_as(ayesha);
  perform public.connect_inbox(ws, 'jobs@chenab-logistics.example', 'imap.gmail.com', 993, 'other-app-password');
  select count(*) into n from public.inbox_messages where workspace_id = ws;
  select * into c from public.email_connections where workspace_id = ws;
  perform pg_temp.record('A different address starts fresh: the old inbox''s emails are gone', n = 0 and c.last_uid is null and c.uid_validity is null
    and c.skipped_files = 0 and c.connection_id <> con and c.last_checked_at is null, format('%s left.', n));

  -- 10 connection tests in 15 minutes
  n := 0;
  for i in 1..12 loop
    if public.start_connection_test() then n := n + 1; end if;
  end loop;
  perform pg_temp.record('A person can test a connection 10 times in 15 minutes', n = 10, format('%s allowed of 12.', n));
  perform pg_temp.act_as_test();
  update private.connection_tests set tested_at = now() - interval '16 minutes';
  perform pg_temp.act_as(ayesha);
  perform pg_temp.record('Then they can test again', public.start_connection_test());

  -- Signed-in people can't use the server's functions, even for their own workspace
  v_text := '';
  begin perform public.start_inbox_check(ws, false); v_text := v_text || 'start '; exception when insufficient_privilege then null; end;
  begin perform public.save_inbox_emails(ws, con, 1, 1, true, null, '[]'); v_text := v_text || 'save '; exception when insufficient_privilege then null; end;
  begin perform public.finish_inbox_check(ws, con, null); v_text := v_text || 'finish '; exception when insufficient_privilege then null; end;
  begin perform public.count_skipped_files(ws, con, '{}'); v_text := v_text || 'count '; exception when insufficient_privilege then null; end;
  begin perform public.add_skipped_email(ws, con, 1, '{}'); v_text := v_text || 'add '; exception when insufficient_privilege then null; end;
  begin perform public.update_inbox_matches(ws, '[]'); v_text := v_text || 'matches '; exception when insufficient_privilege then null; end;
  begin
    insert into public.inbox_messages (workspace_id, mailbox, fingerprint, from_email, received_at)
    values (ws, 'jobs@chenab-logistics.example', repeat('9', 64), 'x@example.com', now());
    v_text := v_text || 'insert ';
  exception when insufficient_privilege then null; end;
  begin update public.email_connections set skipped_files = 0; v_text := v_text || 'settings '; exception when insufficient_privilege then null; end;
  begin update public.inbox_messages set subject = 'x'; v_text := v_text || 'subject '; exception when insufficient_privilege then null; end;
  perform pg_temp.record('Signed-in people can''t call the server''s functions or add emails themselves', v_text = '', coalesce(nullif(v_text, ''), 'All refused.'));
  perform pg_temp.act_as_test();

  select count(*) into n from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.prosecdef;
  perform pg_temp.record('No function people can reach runs with the owner''s rights', n = 0, format('%s do.', n));
  select count(*) into n from information_schema.columns
  where table_schema = 'public' and table_name in ('inbox_messages', 'email_connections') and column_name ~ '(body|text|password)';
  perform pg_temp.record('There is nowhere to store an email''s text or the password', n = 0);

  -- Deleting the workspace while the inbox is connected
  perform pg_temp.act_as_server();
  perform public.save_inbox_emails(ws, c.connection_id, 1, 1, true, null, jsonb_build_array(pg_temp.email('a', 1, true, true, 'CV', null, 'possible')));
  perform pg_temp.act_as(ayesha);
  update public.inbox_messages set removed_at = now();
  perform pg_temp.act_as_server();
  perform public.delete_workspace(ws, ayesha);
  perform pg_temp.act_as_test();
  select (select count(*) from public.inbox_messages where workspace_id = ws) + (select count(*) from public.email_connections where workspace_id = ws)
    + (select count(*) from private.secrets where workspace_id = ws) into n;
  perform pg_temp.record('Deleting the workspace deletes all of it', n = 0, format('%s left.', n));
end $$;

-- ---------------------------------------------------------------------------
-- Results. This stops with an error on purpose, so every change is undone.
-- ---------------------------------------------------------------------------

do $$
declare
  v_failed bigint;
  v_total bigint;
  v_lines text;
begin
  select count(*) filter (where not passed), count(*) into v_failed, v_total from pg_temp.test_results;
  select string_agg(format('%s  %s. %s', case when passed then 'PASS' else 'FAIL' end, check_name, coalesce(detail, '')), E'\n' order by n)
    into v_lines
  from pg_temp.test_results;
  raise exception E'TEST RESULTS: % of % passed\n%', v_total - v_failed, v_total, v_lines;
end $$;

rollback;

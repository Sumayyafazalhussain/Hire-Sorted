-- HireSorted: check how CVs are imported, uploaded and deleted.
--
-- Covers a double click and two tabs, one worker at a time, work that was cut
-- off, three tries, waiting for the scanner, Cancel, the same person twice,
-- two people with one address, uploads that were never finished, deleting
-- people and a workspace, and who may call the server's functions.
--
-- Run it in the Supabase SQL editor (or with the MCP execute_sql tool) after
-- the migrations. The last step always stops with an error that lists the
-- results, which cancels every change the test made. Nothing is left in the
-- database.
--
-- The people and companies are invented: Ayesha Siddiqui, admin of Chenab
-- Logistics, and Bilal Chaudhry, admin of Ravi Textiles.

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

-- One email in the Inbox, with one PDF.
create function pg_temp.email(p_ws uuid, p_letter text, p_name text)
returns uuid language sql as $$
  insert into public.inbox_messages (workspace_id, mailbox, fingerprint, imap_uid, uid_validity, from_name, from_email, subject,
    received_at, attachments)
  values (p_ws, 'careers@chenab-logistics.example', repeat(p_letter, 64), 1, 7, p_name, 'sender@example.com', 'My CV', now(),
    '[{"name": "CV.pdf", "type": "pdf", "size": 1200}]')
  returning id;
$$;

-- One person with one file, as the server sends them.
create function pg_temp.person(p_ws uuid, p_name text, p_email text, p_phone text, p_sha text, p_seen uuid[] default '{}',
  p_joins uuid default null, p_shares boolean default false, p_duplicates jsonb default '[]', p_from text default 'cv',
  p_path text default null)
returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('joins', p_joins, 'seen', to_jsonb(p_seen), 'full_name', p_name, 'email', p_email,
    'phone', p_phone, 'details_from', p_from, 'shares_email', p_shares, 'scanned', p_from <> 'cv', 'duplicates', p_duplicates,
    'files', jsonb_build_array(jsonb_build_object('path', p_ws || '/cvs/' || coalesce(p_path, gen_random_uuid()::text) || '.pdf', 'name', 'CV.pdf', 'type', 'pdf',
      'size', 1200, 'scanned', p_from <> 'cv', 'scan_status', 'pending', 'sha256', repeat(p_sha, 64), 'text', 'words'))));
$$;

insert into auth.users (id, email, aud, role) values
  ('a0000000-0000-4000-8000-00000000000a', 'ayesha@chenab-logistics.example', 'authenticated', 'authenticated'),
  ('b0000000-0000-4000-8000-00000000000b', 'bilal@ravi-textiles.example', 'authenticated', 'authenticated');

do $$
declare
  ayesha uuid := 'a0000000-0000-4000-8000-00000000000a';
  bilal uuid := 'b0000000-0000-4000-8000-00000000000b';
  ws uuid;
  ravi uuid;
  job uuid;
  closed uuid;
  e uuid[] := '{}';
  other_email uuid;
  r jsonb;
  r2 jsonb;
  t uuid;
  i1 uuid;
  i2 uuid;
  imp uuid;
  hira uuid;
  zara uuid;
  p uuid;
  up uuid[];
  n bigint;
  n_2 bigint;
  v text;
  m public.inbox_messages;
begin
  perform pg_temp.act_as(bilal);
  ravi := public.create_workspace('Ravi Textiles', 'Textiles', '201–500', 'Pakistan', 'Bilal Chaudhry');
  perform pg_temp.act_as(ayesha);
  ws := public.create_workspace('Chenab Logistics', 'Logistics and transport', '51–200', 'Pakistan', 'Ayesha Siddiqui');
  insert into public.jobs (workspace_id, code, title, city, description, min_years, max_years)
  values (ws, 'MERN-01', 'MERN Stack Developer', 'Lahore', 'Build our web apps.', 1, 2) returning id into job;
  insert into public.jobs (workspace_id, code, title, city, description, min_years, max_years, status)
  values (ws, 'OLD-01', 'Old job', 'Lahore', 'Closed.', 1, 2, 'closed') returning id into closed;
  perform public.connect_inbox(ws, 'careers@chenab-logistics.example', 'imap.gmail.com', 993, 'app-password');
  perform pg_temp.act_as_test();
  foreach v in array array['1', '2', '3', '4', '5', '6', '7', '8'] loop
    e := e || pg_temp.email(ws, v, 'Person ' || v);
  end loop;
  other_email := pg_temp.email(ravi, '9', 'Ravi Person');

  -- Starting
  perform pg_temp.act_as_server();
  r := public.our_addresses(ws);
  perform pg_temp.record('The company''s own addresses are the inbox and the team''s',
    r = '{"inbox": "careers@chenab-logistics.example", "members": ["ayesha@chenab-logistics.example"]}', r::text);
  r := public.start_inbox_import(ws, ayesha, closed, e);
  perform pg_temp.record('A closed job can''t be chosen', r ->> 'answer' = 'no-job', r::text);
  r := public.start_inbox_import(ws, ayesha, job, e[1:4] || other_email || e[1]);
  imp := (r ->> 'import')::uuid;
  perform pg_temp.record('Each email is listed once, and another company''s email is left out', r ->> 'total' = '4', r::text);
  r := public.start_inbox_import(ws, ayesha, job, e[1:4]);
  perform pg_temp.record('A double click doesn''t start it twice', r ->> 'answer' = 'nothing'
    and (select count(*) from public.import_jobs where workspace_id = ws) = 1, r::text);

  -- One worker at a time
  r := public.claim_import_items(ws, 2, 60, '{}', false);
  t := (r ->> 'ticket')::uuid;
  i1 := (r #>> '{items,0,id}')::uuid;
  i2 := (r #>> '{items,1,id}')::uuid;
  r2 := public.claim_import_items(ws, 2, 60, '{}', false);
  perform pg_temp.record('A second tab gets nothing to do while the first one works', jsonb_array_length(r -> 'items') = 2 and r2 ->> 'answer' = 'busy', r2::text);
  perform pg_temp.record('Another company isn''t kept waiting by it', public.claim_import_items(ravi, 2, 60, '{}', false) ->> 'answer' = 'idle');
  r := public.save_cvs(ws, i1, gen_random_uuid(), 'imported', pg_temp.person(ws, 'X', null, null, 'a'), '[]');
  perform pg_temp.record('Nothing is saved with someone else''s ticket', r ->> 'answer' = 'gone');

  -- Saving
  r := public.save_cvs(ws, i1, t, 'imported', pg_temp.person(ws, 'Hira Baig', 'Hira.Baig@example.com', '+92 300 1234567', 'a'), '[]');
  select id into hira from public.candidates where workspace_id = ws;
  select * into m from public.inbox_messages where id = e[1];
  perform pg_temp.record('An import saves the person, the file, the job and the email together', r ->> 'answer' = 'saved'
    and (select count(*) from public.applications where job_id = job and candidate_id = hira and status = 'new' and score is null) = 1
    and (select count(*) from public.cv_files where candidate_id = hira and scan_status = 'pending' and inbox_message_id = e[1]) = 1
    and m.outcome = 'imported' and m.candidate_id = hira and m.job_id = job);
  r := public.save_cvs(ws, i1, t, 'imported', pg_temp.person(ws, 'Hira Baig', 'other@example.com', null, 'b'), '[]');
  perform pg_temp.record('Saving the same email again does nothing', r ->> 'answer' = 'gone'
    and (select count(*) from public.candidates where workspace_id = ws) = 1);

  r := public.save_cvs(ws, i2, t, 'imported', pg_temp.person(ws, 'Hira Baig', 'hira.baig@example.com', null, 'b'), '[]');
  perform pg_temp.record('Someone who was added in the meantime is noticed', r ->> 'answer' = 'look-again'
    and (select count(*) from public.candidates where workspace_id = ws) = 1);
  select count(*), max(l.full_name) into n, v from public.find_people_like(ws, 'HIRA.BAIG@example.com', null, '{}') l;
  select count(*) into n_2 from public.find_people_like(ws, null, '0300-1234567', '{}');
  perform pg_temp.record('People are found by address, by phone however it''s written, and by file', n = 1 and v = 'Hira Baig' and n_2 = 1
    and (select same_file from public.find_people_like(ws, null, null, array[repeat('a', 64)])));
  r := public.save_cvs(ws, i2, t, 'merged', pg_temp.person(ws, 'Hira B.', 'hira.baig@example.com', null, 'b', array[hira], hira), '[]');
  perform pg_temp.record('A second CV joins the same person', r ->> 'new_people' = '0'
    and (select count(*) from public.candidates where workspace_id = ws) = 1
    and (select count(*) from public.cv_files where candidate_id = hira) = 2
    and (select count(*) from public.applications where candidate_id = hira) = 1
    and (select full_name || phone from public.candidates where id = hira) = 'Hira Baig+92 300 1234567');

  -- Cut off, and three tries
  r := public.claim_import_items(ws, 1, 60, '{}', false);
  i1 := (r #>> '{items,0,id}')::uuid;
  update public.import_items set work_until = now() - interval '1 second' where id = i1;
  r := public.claim_import_items(ws, 1, 60, '{}', false);
  perform pg_temp.record('Work that was cut off is given out again, after the others', r ->> 'answer' = 'work' and (r #>> '{items,0,id}')::uuid <> i1);
  perform public.release_import_items(ws, (r ->> 'ticket')::uuid, array[(r #>> '{items,0,id}')::uuid], false, 'scanner', 60);
  select attempts into n from public.import_items where id = (r #>> '{items,0,id}')::uuid;
  r2 := public.claim_import_items(ws, 1, 60, '{}', false);
  perform pg_temp.record('When the scanner doesn''t answer, every CV waits and no try is counted', n = 0 and r2 ->> 'answer' = 'held'
    and r2 ->> 'reason' = 'scanner', r2::text);
  r := public.claim_import_items(ws, 5, 60, '{}', true);
  perform pg_temp.record('“Try again” goes on at once', jsonb_array_length(r -> 'items') = 2);
  perform public.release_import_items(ws, (r ->> 'ticket')::uuid, array[i1], true, null, 0);
  perform public.release_import_items(ws, (r ->> 'ticket')::uuid, array(select id from public.import_items where ticket = (r ->> 'ticket')::uuid), false, null, 0);
  update public.import_items set attempts = 2 where id = i1;
  r := public.claim_import_items(ws, 5, 60, '{}', false);
  perform public.release_import_items(ws, (r ->> 'ticket')::uuid, array[i1], true, null, 0);
  select m2.outcome into v from public.inbox_messages m2 join public.import_items i on i.inbox_message_id = m2.id where i.id = i1;
  perform pg_temp.record('After three tries it''s marked, and the others go on', v = 'failed'
    and (select count(*) from public.import_items where ticket = (r ->> 'ticket')::uuid and status = 'working') = 1, v);
  t := (r ->> 'ticket')::uuid;
  select id into i2 from public.import_items where ticket = t and status = 'working';

  -- Cancel
  perform public.cancel_imports(ws, array[imp]);
  r := public.save_cvs(ws, i2, t, 'imported', pg_temp.person(ws, 'Omar Farooq', 'omar.farooq@example.com', null, 'c'), '[]');
  r2 := public.import_progress(ws, array[imp]);
  perform pg_temp.record('Cancel lets the CV in work finish and keeps what''s done', r ->> 'answer' = 'saved' and r2 #>> '{0,state}' = 'cancelled'
    and r2 #>> '{0,finished}' = '4' and r2 #>> '{0,newPeople}' = '2', r2::text);
  r := public.start_inbox_import(ws, ayesha, job, e[1:4]);
  perform pg_temp.record('Only the one that didn''t work can be imported again', r ->> 'total' = '1');
  perform public.cancel_imports(ws, array[(r ->> 'import')::uuid]);
  r := public.claim_import_items(ws, 5, 60, '{}', false);
  perform pg_temp.record('After Cancel nothing is left to do', r ->> 'answer' = 'idle' and not exists (
    select 1 from public.import_jobs where workspace_id = ws and finished_at is null));

  -- One address, two names. One phone, two addresses.
  r := public.start_inbox_import(ws, ayesha, job, e[5:7]);
  r := public.claim_import_items(ws, 5, 60, '{}', false);
  t := (r ->> 'ticket')::uuid;
  r2 := public.save_cvs(ws, (r #>> '{items,0,id}')::uuid, t, 'imported', pg_temp.person(ws, 'Zara Sheikh', 'hira.baig@example.com', null, 'd',
    array[hira], null, true, jsonb_build_array(jsonb_build_object('id', hira, 'reason', 'email'))), '[]');
  select id into zara from public.candidates where full_name = 'Zara Sheikh' and workspace_id = ws;
  perform pg_temp.record('One address with a clearly different name stays two people, marked “Possible duplicate”', r2 ->> 'new_people' = '1'
    and exists (select 1 from public.possible_duplicates where candidate_id = least(hira, zara) and other_id = greatest(hira, zara) and reason = 'email'));
  begin
    perform public.save_cvs(ws, (r #>> '{items,1,id}')::uuid, t, 'imported', pg_temp.person(ws, 'Hira Baig', 'hira.baig@example.com', null, 'e',
      array[hira, zara]), '[]');
    v := 'It was saved.';
  exception when unique_violation then v := 'refused'; end;
  perform pg_temp.record('The database itself refuses a second person with one address', v = 'refused', v);
  r2 := public.save_cvs(ws, (r #>> '{items,1,id}')::uuid, t, 'unreadable', '[]', '[{"name": "CV.pdf", "problem": "password"}]');
  select * into m from public.inbox_messages where id = e[6];
  perform pg_temp.record('An email with only an unreadable file makes no person and says why', m.outcome = 'unreadable' and m.candidate_id is null
    and m.file_problems #>> '{0,problem}' = 'password');

  -- An email deleted from the Inbox while it waits
  perform public.release_import_items(ws, t, array[(r #>> '{items,2,id}')::uuid], false, null, 0);
  perform pg_temp.act_as(ayesha);
  update public.inbox_messages set removed_at = now() where id = e[7];
  perform pg_temp.act_as_server();
  r := public.claim_import_items(ws, 5, 60, '{}', false);
  perform pg_temp.record('An email deleted from the Inbox while it waits isn''t imported', r ->> 'answer' = 'idle');

  -- Uploads
  r := public.start_upload(ws, ayesha, null, array['a.pdf', 'b.pdf', 'c.pdf']);
  imp := (r ->> 'import')::uuid;
  select array_agg(value::uuid order by ordinality) into up from jsonb_array_elements_text(r -> 'items') with ordinality;
  r := public.claim_import_items(ws, 5, 60, array[imp], false);
  perform pg_temp.record('Files that haven''t arrived aren''t worked on', r ->> 'answer' = 'idle'
    and (select finished_at is null from public.import_jobs where id = imp));
  insert into storage.objects (bucket_id, name) values ('cv-files', ws || '/uploads/' || up[1]), ('cv-files', ws || '/uploads/' || up[2]);
  r := public.claim_import_items(ws, 5, 60, array[imp], false);
  perform pg_temp.record('Files that arrived are', jsonb_array_length(r -> 'items') = 2 and r #>> '{items,0,file_name}' = 'a.pdf');
  t := (r ->> 'ticket')::uuid;
  r2 := public.save_cvs(ws, up[1], t, 'imported', pg_temp.person(ws, 'Sana Malik', null, null, 'f'), '[]');
  select id into p from public.candidates where full_name = 'Sana Malik';
  r2 := public.save_cvs(ws, up[2], t, 'same-file', jsonb_set(pg_temp.person(ws, 'Sana Malik', null, null, 'f', array[p], p), '{0,files}', '[]'), '[]');
  perform pg_temp.record('Without a job they''re only in All CVs, and the same file isn''t kept twice',
    not exists (select 1 from public.applications where candidate_id = p) and (select count(*) from public.cv_files where candidate_id = p) = 1);
  update public.import_jobs set sending_until = now() - interval '1 second' where id = imp;
  r := public.claim_import_items(ws, 5, 60, '{}', false);
  select status into v from public.import_jobs where id = imp;
  perform pg_temp.record('When the page is closed, a file that never arrived doesn''t keep the upload open', v = 'done', v);
  insert into storage.objects (bucket_id, name) values ('cv-files', ws || '/uploads/' || up[3]);
  r := public.claim_import_items(ws, 5, 60, '{}', false);
  perform pg_temp.record('If it still arrives later, it''s imported', r #>> '{items,0,id}' = up[3]::text
    and (select status = 'running' from public.import_jobs where id = imp));
  perform public.release_import_items(ws, (r ->> 'ticket')::uuid, array[up[3]], false, null, 0);

  -- Unfinished uploads, after a day
  r := public.tidy_imports(ws);
  perform pg_temp.record('Nothing is tidied away on the same day', r = '{"files": [], "removed": 0}', r::text);
  perform pg_temp.act_as_test();
  update public.import_items set created_at = now() - interval '25 hours' where id = up[3];
  update storage.objects set created_at = now() - interval '25 hours' where bucket_id = 'cv-files' and name like ws || '/%';
  insert into storage.objects (bucket_id, name, created_at) select 'cv-files', storage_path, now() - interval '25 hours' from public.cv_files where candidate_id = p;
  insert into storage.objects (bucket_id, name, created_at) values ('cv-files', ravi || '/uploads/x', now() - interval '25 hours');
  perform pg_temp.act_as_server();
  r := public.tidy_imports(ws);
  perform pg_temp.record('After a day an unfinished upload goes, and its file with it. Real CVs and other companies'' files stay',
    r ->> 'removed' = '1' and jsonb_array_length(r -> 'files') = 3 and not (r -> 'files')::text like '%/cvs/%' and not (r -> 'files')::text like '%' || ravi || '%', r::text);

  -- Two companies
  r := public.start_inbox_import(ravi, bilal, job, array[other_email]);
  perform pg_temp.record('One company can''t import into the other''s job', r ->> 'answer' = 'no-job');
  perform pg_temp.record('One company never finds the other''s people', not exists (
    select 1 from public.find_people_like(ravi, 'hira.baig@example.com', '+92 300 1234567', array[repeat('a', 64)])));
  perform pg_temp.act_as(bilal);
  select (select count(*) from public.import_items) + (select count(*) from public.possible_duplicates) + (select count(*) from public.candidates) into n;
  perform pg_temp.record('Bilal sees none of Chenab Logistics'' imports or people', n = 0, format('%s seen.', n));

  -- Signed-in people can't call any of the server's functions
  v := '';
  perform pg_temp.act_as(ayesha);
  begin perform public.start_inbox_import(ws, ayesha, job, e); v := v || 'start '; exception when insufficient_privilege then null; end;
  begin perform public.start_upload(ws, ayesha, job, array['x']); v := v || 'upload '; exception when insufficient_privilege then null; end;
  begin perform public.claim_import_items(ws, 1, 1, '{}', false); v := v || 'claim '; exception when insufficient_privilege then null; end;
  begin perform public.release_import_items(ws, ws, '{}', false, null, 0); v := v || 'release '; exception when insufficient_privilege then null; end;
  begin perform public.find_people_like(ws, 'x', null, '{}'); v := v || 'find '; exception when insufficient_privilege then null; end;
  begin perform public.save_cvs(ws, ws, ws, 'imported', '[]', '[]'); v := v || 'save '; exception when insufficient_privilege then null; end;
  begin perform public.cancel_imports(ws, '{}'); v := v || 'cancel '; exception when insufficient_privilege then null; end;
  begin perform public.import_progress(ws, '{}'); v := v || 'progress '; exception when insufficient_privilege then null; end;
  begin perform public.tidy_imports(ws); v := v || 'tidy '; exception when insufficient_privilege then null; end;
  begin perform public.our_addresses(ws); v := v || 'addresses '; exception when insufficient_privilege then null; end;
  begin perform public.files_of_people(ws, '{}'); v := v || 'files '; exception when insufficient_privilege then null; end;
  begin perform public.delete_people(ws, ayesha, '{}', '{}'); v := v || 'delete '; exception when insufficient_privilege then null; end;
  begin perform public.files_of_workspace(ws); v := v || 'workspace files '; exception when insufficient_privilege then null; end;
  begin perform public.delete_workspace(ws, ayesha); v := v || 'delete workspace '; exception when insufficient_privilege then null; end;
  perform pg_temp.record('Signed-in people can''t call any of the server''s 14 functions', v = '', coalesce(nullif(v, ''), 'All refused.'));
  perform pg_temp.act_as_test();
  select count(*) into n from pg_proc f where f.pronamespace = 'public'::regnamespace and f.prosecdef;
  perform pg_temp.record('No function people can reach runs with the owner''s rights', n = 0, format('%s do.', n));

  -- Deleting people. One email held CVs of two people.
  perform pg_temp.act_as_server();
  update public.cv_files set file_name = 'Hira.pdf' where candidate_id = hira and inbox_message_id = e[1];
  insert into public.cv_files (workspace_id, candidate_id, storage_path, file_name, file_type, size_bytes, source, inbox_message_id)
  values (ws, zara, ws || '/cvs/zara-2.pdf', 'Zara.pdf', 'pdf', 1000, 'email', e[1]);
  update public.inbox_messages set attachments = '[{"name": "Hira.pdf", "type": "pdf"}, {"name": "Zara.pdf", "type": "pdf"}]' where id = e[1];
  perform public.delete_people(ws, ayesha, array[hira], array(select public.files_of_people(ws, array[hira])));
  select * into m from public.inbox_messages where id = e[1];
  perform pg_temp.record('An email with two people stays for the other one, without the deleted one''s file name',
    m.removed_at is null and m.candidate_id = zara and m.attachments = '[{"name": "Zara.pdf", "type": "pdf"}]', m.attachments::text);
  select * into m from public.inbox_messages where id = e[2];
  perform pg_temp.record('Their own emails are cleared and leave the Inbox', m.removed_at is not null and m.from_name is null and m.from_email = ''
    and m.subject = '' and m.attachments = '[]');
  perform pg_temp.record('The other person''s “Possible duplicate” mark goes too', not exists (select 1 from public.possible_duplicates where workspace_id = ws));
  r := public.start_inbox_import(ws, ayesha, job, e[1:4]);
  perform pg_temp.record('Their emails can''t be imported again', r ->> 'total' = '1', r::text);
  perform public.save_inbox_emails(ws, (select connection_id from public.email_connections where workspace_id = ws), 7, 1, true, null,
    jsonb_build_array(jsonb_build_object('fingerprint', repeat('2', 64), 'uid', 2, 'keep', true, 'has_file', false, 'from_name', 'Hira Baig',
      'from_email', 'hira.baig@example.com', 'subject', 'My CV', 'received_at', now(), 'attachments', '[]'::jsonb, 'job_id', null, 'match', null,
      'matched_in', null, 'problem', null)));
  select * into m from public.inbox_messages where fingerprint = repeat('2', 64) and workspace_id = ws;
  perform pg_temp.record('The next check of the inbox doesn''t bring them back', m.removed_at is not null and m.from_email = '' and m.subject = '');

  -- The whole workspace
  perform pg_temp.record('Only an admin of this workspace can delete it', not public.delete_workspace(ws, bilal));
  perform pg_temp.record('Every stored file of the workspace is listed for deletion',
    (select count(*) from public.files_of_workspace(ws)) = (select count(*) from storage.objects where bucket_id = 'cv-files' and name like ws || '/%'));
  perform pg_temp.record('Deleting the workspace works', public.delete_workspace(ws, ayesha));
  select (select count(*) from public.candidates where workspace_id = ws) + (select count(*) from public.import_items where workspace_id = ws)
    + (select count(*) from public.import_jobs where workspace_id = ws) + (select count(*) from public.inbox_messages where workspace_id = ws)
    + (select count(*) from public.cv_files where workspace_id = ws) into n;
  perform pg_temp.act_as_test();
  perform pg_temp.record('Nothing of it is left', n = 0 and not exists (select 1 from private.secrets where workspace_id = ws), format('%s left.', n));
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

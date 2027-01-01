-- HireSorted: check how CVs are read with the company's AI key, and who may
-- write the results.
--
-- Covers a double click and two tabs, the same file twice, work that was cut
-- off, three tries, waiting for the AI company or a new key, an old ticket, a
-- newer CV, two people with one address, deleting people while their CV is
-- read, and what people can't change directly in the database.
--
-- Run it in the Supabase SQL editor (or with the MCP execute_sql tool) after
-- the migrations. The last step always stops with an error that lists the
-- results, which cancels every change the test made. Nothing is left in the
-- database. The key in it is made up, and nothing is sent to any AI company.
--
-- The people and companies are invented: Ayesha Siddiqui, admin of Chenab
-- Logistics, Hina Javed, recruiter there, and Bilal Chaudhry, admin of Ravi
-- Textiles.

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

-- A person with one CV file. p_sha is the letter its fingerprint is made of.
create function pg_temp.cv(p_ws uuid, p_name text, p_email text, p_sha text, p_from text default 'cv', p_person uuid default null,
  p_ago interval default '0')
returns uuid language plpgsql as $$
declare
  v_person uuid := p_person;
begin
  if v_person is null then
    insert into public.candidates (workspace_id, full_name, email, phone, details_from)
    values (p_ws, p_name, p_email, '0300-1234567', p_from) returning id into v_person;
  end if;
  insert into public.cv_files (workspace_id, candidate_id, storage_path, file_name, file_type, size_bytes, source, sha256, extracted_text, created_at)
  values (p_ws, v_person, p_ws || '/cvs/' || gen_random_uuid() || '.pdf', 'CV.pdf', 'pdf', 1200, 'upload', repeat(p_sha, 64), 'words', now() - p_ago);
  return v_person;
end;
$$;

-- Puts every file that isn't in the list yet in it.
create function pg_temp.queue_all(p_ws uuid)
returns void language plpgsql as $$
begin
  for i in 1..5 loop
    perform public.queue_readings(p_ws, (
      select coalesce(jsonb_agg(jsonb_build_object('id', f ->> 'id', 'read', true)), '[]')
      from jsonb_array_elements(public.unsorted_cv_files(p_ws, 50)) as f where not (f ->> 'sorted')::boolean));
  end loop;
end;
$$;

-- What the server saves for one CV.
create function pg_temp.result(p_name text, p_email text, p_city text default 'Lahore')
returns jsonb language sql as $$
  select jsonb_build_object('answer', jsonb_build_object('name', p_name), 'provider', 'anthropic', 'model', 'test-model', 'from_scan', false,
    'notes', '["hidden-text"]'::jsonb, 'to_check', '["phone"]'::jsonb, 'full_name', p_name, 'email', p_email, 'phone', '0300-1234567',
    'details_from', 'cv', 'current_job', 'Accountant at Gulberg Traders', 'city', p_city, 'years_experience', 2.5,
    'education', 'BCom, 2021', 'education_level', 'bachelor', 'skills', '["Excel", "QuickBooks"]'::jsonb,
    'work_history', '[{"title": "Accountant", "company": "Gulberg Traders", "start": "2022-01", "end": null, "current": true}]'::jsonb);
$$;

insert into auth.users (id, email, aud, role) values
  ('a0000000-0000-4000-8000-00000000000a', 'ayesha@chenab-logistics.example', 'authenticated', 'authenticated'),
  ('b0000000-0000-4000-8000-00000000000b', 'bilal@ravi-textiles.example', 'authenticated', 'authenticated'),
  ('c0000000-0000-4000-8000-00000000000c', 'hina@chenab-logistics.example', 'authenticated', 'authenticated');

do $$
declare
  ayesha uuid := 'a0000000-0000-4000-8000-00000000000a';
  bilal uuid := 'b0000000-0000-4000-8000-00000000000b';
  hina uuid := 'c0000000-0000-4000-8000-00000000000c';
  ws uuid;
  ravi uuid;
  job uuid;
  req uuid;
  app uuid;
  hira uuid;
  hira_twin uuid;
  zara uuid;
  sana uuid;
  omar uuid;
  ravi_person uuid;
  k timestamptz;
  r jsonb;
  r2 jsonb;
  t uuid;
  i1 uuid;
  i2 uuid;
  n bigint;
  v text;
  c public.candidates;
  x public.cv_readings;
  done text := '';
  made_up constant text := 'sk-ant-api03-MadeUpForTheTestOnly00000000000000';
begin
  perform pg_temp.act_as(bilal);
  ravi := public.create_workspace('Ravi Textiles', 'Textiles', '201–500', 'Pakistan', 'Bilal Chaudhry');
  perform pg_temp.act_as(ayesha);
  ws := public.create_workspace('Chenab Logistics', 'Logistics and transport', '51–200', 'Pakistan', 'Ayesha Siddiqui');
  insert into public.jobs (workspace_id, code, title, city, description, min_years, max_years)
  values (ws, 'ACC-01', 'Accountant', 'Lahore', 'Keep our books.', 1, 2) returning id into job;
  insert into public.job_requirements (workspace_id, job_id, label, kind, position) values (ws, job, 'Excel', 'must', 0) returning id into req;
  perform pg_temp.act_as_test();
  insert into public.members (workspace_id, user_id, role, full_name) values (ws, hina, 'recruiter', 'Hina Javed');

  -- The list
  perform pg_temp.act_as_server();
  hira := pg_temp.cv(ws, 'Hira Baig', 'hira.baig@example.com', 'a');
  perform pg_temp.cv(ws, null, null, 'a', 'cv', hira);
  hira_twin := pg_temp.cv(ws, 'Hira B', 'hira.b@example.com', 'a', 'email');
  zara := pg_temp.cv(ws, 'Zara Sheikh', 'zara@example.com', 'b', 'email');
  ravi_person := pg_temp.cv(ravi, 'Ravi Person', 'ravi.person@example.com', 'a');
  r := public.unsorted_cv_files(ws, 50);
  perform pg_temp.record('Only this company''s files are looked at', jsonb_array_length(r) = 4 and not r @> jsonb_build_array(jsonb_build_object('person', ravi_person)), format('%s files.', jsonb_array_length(r)));
  perform pg_temp.queue_all(ws);
  perform pg_temp.queue_all(ws);
  select count(*) into n from public.cv_readings where workspace_id = ws and status = 'waiting';
  perform pg_temp.record('The same file of one person is in the list once', n = 3
    and (select count(*) from public.cv_readings where workspace_id = ws and status = 'skipped') = 1, format('%s waiting.', n));
  perform pg_temp.record('Nothing is left to sort', public.unsorted_cv_files(ws, 50) = '[]');

  r := public.claim_readings(ws, 5, 60, false);
  perform pg_temp.record('Without a key nothing is given out', r = '{"answer": "no-key"}' and not exists (select 1 from public.cv_readings where status = 'working'), r::text);

  perform pg_temp.act_as(ayesha);
  perform public.save_ai_key(ws, 'anthropic', made_up);
  perform pg_temp.act_as_server();
  select added_at into k from public.ai_keys where workspace_id = ws;

  -- One worker, and the same file of two people is sent once
  r := public.claim_readings(ws, 5, 60, false);
  t := (r ->> 'ticket')::uuid;
  perform pg_temp.record('The same file of two people isn''t given out twice at once', jsonb_array_length(r -> 'items') = 2, format('%s given out.', jsonb_array_length(r -> 'items')));
  r2 := public.claim_readings(ws, 5, 60, true);
  perform pg_temp.record('A second tab gets nothing while the first one works', r2 ->> 'answer' = 'busy', r2::text);
  i1 := (select id from public.cv_readings where candidate_id = hira and status = 'working');
  i2 := (select id from public.cv_readings where candidate_id = zara and status = 'working');
  if i1 is null then i1 := (select id from public.cv_readings where candidate_id = hira_twin and status = 'working'); end if;
  select candidate_id into omar from public.cv_readings where id = i1;
  perform pg_temp.record('A wrong ticket saves nothing', public.save_reading(ws, i1, gen_random_uuid(), pg_temp.result('Planted Name', 'planted@example.com')) = 'gone'
    and not exists (select 1 from public.candidates where full_name = 'Planted Name'));
  perform pg_temp.record('Another company''s request saves nothing either', public.save_reading(ravi, i1, t, pg_temp.result('Planted Name', 'planted@example.com')) = 'gone');
  v := public.save_reading(ws, i1, t, pg_temp.result('Hira Baig', 'hira.baig@example.com'));
  select * into c from public.candidates where id = omar;
  select * into x from public.cv_readings where id = i1;
  perform pg_temp.record('What was read is saved', v = 'saved' and c.city = 'Lahore' and c.skills = '{Excel,QuickBooks}' and c.years_experience = 2.5
    and c.education_level = 'bachelor' and c.work_history -> 0 ->> 'company' = 'Gulberg Traders' and x.status = 'done' and x.shown
    and x.notes = '{hidden-text}' and x.to_check = '{phone}', v);
  perform pg_temp.record('Saving it again does nothing', public.save_reading(ws, i1, t, pg_temp.result('Other Name', 'other@example.com')) = 'gone'
    and (select full_name from public.candidates where id = omar) = 'Hira Baig');
  r := public.reading_progress(ws);
  perform pg_temp.record('The progress counts what''s read and what''s left', r ->> 'left' = '2' and r ->> 'read' = '1', r::text);

  -- Three tries
  perform public.release_readings(ws, t, array[i2], 'slow', null, null, k);
  r := public.claim_readings(ws, 1, 60, false);
  perform pg_temp.record('The second copy comes with the first one''s answer, so it isn''t paid for again',
    r #>> '{items,0,known,answer,name}' = 'Hira Baig' and r #>> '{items,0,known,provider}' = 'anthropic', r::text);
  perform public.save_reading(ws, (r #>> '{items,0,id}')::uuid, (r ->> 'ticket')::uuid, pg_temp.result('Hira Baig', 'hira.baig@example.com'));
  perform pg_temp.record('Two people with one address are marked, and both stay', (select count(*) from public.possible_duplicates
      where workspace_id = ws and reason = 'email' and (candidate_id, other_id) = (least(hira, hira_twin), greatest(hira, hira_twin))) = 1
    and (select count(*) from public.candidates where workspace_id = ws and email = 'hira.baig@example.com') = 2
    and (select count(*) from public.candidates where workspace_id = ws and shares_email) = 1);
  r := public.claim_readings(ws, 5, 60, false);
  perform public.release_readings(ws, (r ->> 'ticket')::uuid, array[i2], 'answer', null, null, k);
  r := public.claim_readings(ws, 5, 60, false);
  perform pg_temp.record('It''s tried a third time', r #>> '{items,0,id}' = i2::text and (select attempts from public.cv_readings where id = i2) = 3, r ->> 'answer');
  perform public.release_readings(ws, (r ->> 'ticket')::uuid, array[i2], 'answer', null, null, k);
  select * into x from public.cv_readings where id = i2;
  r := public.claim_readings(ws, 5, 60, true);
  perform pg_temp.record('After three tries it stops', x.status = 'failed' and x.problem = 'answer' and r ->> 'answer' = 'idle', x.status);
  n := public.retry_readings(ravi, null);
  perform pg_temp.record('“Try again” of another company doesn''t touch it', n = 0);
  n := public.retry_readings(ws, array[zara]);
  perform pg_temp.record('“Try again” gives it three new tries', n = 1 and public.retry_readings(ws, array[zara]) = 0
    and (select attempts from public.cv_readings where id = i2) = 0);

  -- Cut off three times
  for i in 1..3 loop
    r := public.claim_readings(ws, 5, 60, false);
    update public.cv_readings set work_until = now() - interval '1 second' where id = i2;
  end loop;
  r := public.claim_readings(ws, 5, 60, false);
  select * into x from public.cv_readings where id = i2;
  perform pg_temp.record('Work that was cut off counts as a try', x.status = 'failed' and x.attempts = 3 and x.problem = 'ours', x.status);
  perform pg_temp.record('An old ticket can''t save anything', public.save_reading(ws, i2, (r ->> 'ticket')::uuid, pg_temp.result('Zara', null)) = 'gone');
  perform public.retry_readings(ws, null);

  -- Waiting
  r := public.claim_readings(ws, 5, 60, false);
  perform public.release_readings(ws, (r ->> 'ticket')::uuid, array[i2], null, 'limit', 40, k);
  r := public.claim_readings(ws, 5, 60, false);
  perform pg_temp.record('With a limit everything waits as long as the company says, and it isn''t a try', r ->> 'answer' = 'held' and r ->> 'reason' = 'limit'
    and (r ->> 'seconds')::int between 38 and 40 and (select attempts from public.cv_readings where id = i2) = 0, r::text);
  r := public.claim_readings(ws, 5, 60, true);
  perform pg_temp.record('“Try again now” doesn''t wait', r ->> 'answer' = 'work', r ->> 'answer');
  perform public.release_readings(ws, (r ->> 'ticket')::uuid, array[i2], null, 'limit', null, k);
  select held_times into n from public.ai_keys where workspace_id = ws;
  r := public.claim_readings(ws, 5, 60, false);
  perform pg_temp.record('Each wait is longer than the one before', n = 2 and (r ->> 'seconds')::int between 118 and 120, r::text);
  r := public.claim_readings(ws, 5, 60, true);
  perform public.release_readings(ws, (r ->> 'ticket')::uuid, array[i2], null, 'key', null, k);
  r := public.claim_readings(ws, 5, 60, false);
  perform pg_temp.record('A wrong key waits until someone does something', r ->> 'answer' = 'held' and r ->> 'reason' = 'key' and r -> 'seconds' = 'null', r::text);
  r := public.claim_readings(ws, 5, 60, true);
  t := (r ->> 'ticket')::uuid;
  perform pg_sleep(0.01);
  perform pg_temp.act_as(ayesha);
  perform public.save_ai_key(ws, 'google', 'AIzaMadeUpForTheTestOnly000000000000000');
  perform pg_temp.act_as_test();
  -- One transaction has one time, so the new key gets a later one by hand.
  update public.ai_keys set added_at = k + interval '1 second' where workspace_id = ws;
  perform pg_temp.act_as_server();
  perform public.release_readings(ws, t, array[i2], null, 'key', null, k);
  r := public.claim_readings(ws, 5, 60, false);
  perform pg_temp.record('A new key starts at once, and the old key''s problem doesn''t stop it', r ->> 'answer' = 'work', r::text);
  select added_at into k from public.ai_keys where workspace_id = ws;
  for i in 1..20 loop
    perform public.release_readings(ws, (r ->> 'ticket')::uuid, array[i2], null, 'down', null, k);
    r := public.claim_readings(ws, 5, 60, true);
  end loop;
  select * into x from public.cv_readings where id = i2;
  perform pg_temp.record('A CV that never gets an answer stops at some point', x.status = 'failed' and x.problem = 'down' and r ->> 'answer' = 'idle', x.status);

  perform public.retry_readings(ws, null);
  r := public.claim_readings(ws, 5, 60, true);
  perform public.release_readings(ws, (r ->> 'ticket')::uuid, array[i2], 'long', null, null, k);
  select * into x from public.cv_readings where id = i2;
  perform pg_temp.record('A file that''s too long isn''t tried again by itself', x.status = 'failed' and x.attempts = 1 and x.problem = 'long', x.status);
  perform public.retry_readings(ws, null);
  update public.cv_files set scan_status = 'infected', virus_scanned_at = now() where id = (select q.cv_file_id from public.cv_readings q where q.id = i2);
  r := public.claim_readings(ws, 5, 60, true);
  perform pg_temp.record('A file with a virus is never given out', r ->> 'answer' = 'idle' and (select q.status from public.cv_readings q where q.id = i2) = 'skipped', r::text);

  -- A newer CV
  sana := pg_temp.cv(ws, 'Sana Malik', 'sana@example.com', 'c', 'cv', null, '2 days');
  perform pg_temp.cv(ws, null, null, 'd', 'cv', sana, '1 day');
  perform pg_temp.queue_all(ws);
  r := public.claim_readings(ws, 5, 60, true);
  t := (r ->> 'ticket')::uuid;
  i1 := (select q.id from public.cv_readings q where q.candidate_id = sana and q.sha256 = repeat('c', 64));
  i2 := (select q.id from public.cv_readings q where q.candidate_id = sana and q.sha256 = repeat('d', 64));
  perform public.save_reading(ws, i2, t, pg_temp.result('Sana Malik', 'sana@example.com', 'Karachi'));
  v := public.save_reading(ws, i1, t, pg_temp.result('Sana Malik', 'sana@example.com', 'Multan'));
  perform pg_temp.record('An older CV that''s read later doesn''t replace the newer one', v = 'older' and (select city from public.candidates where id = sana) = 'Karachi'
    and (select count(*) from public.cv_readings q where q.candidate_id = sana and q.shown and q.id = i2) = 1
    and (select count(*) from public.cv_readings q where q.candidate_id = sana and q.status = 'done') = 2, v);
  perform pg_temp.record('Their own address isn''t a duplicate', not exists (select 1 from public.possible_duplicates where sana in (candidate_id, other_id)));

  -- Deleted while it's read
  omar := pg_temp.cv(ws, 'Omar Farooq', 'omar@example.com', 'e');
  perform pg_temp.queue_all(ws);
  r := public.claim_readings(ws, 5, 60, true);
  i1 := (r #>> '{items,0,id}')::uuid;
  perform public.delete_people(ws, ayesha, array[omar], array(select public.files_of_people(ws, array[omar])));
  perform pg_temp.record('Someone who''s deleted while their CV is read stays deleted', public.save_reading(ws, i1, (r ->> 'ticket')::uuid, pg_temp.result('Omar Farooq', 'omar@example.com')) = 'gone'
    and not exists (select 1 from public.candidates where id = omar) and not exists (select 1 from public.cv_readings where id = i1));

  -- What people can and can't do directly
  perform pg_temp.act_as(hina);
  insert into public.applications (workspace_id, job_id, candidate_id) values (ws, job, hira) returning id into app;
  update public.applications set status = 'shortlisted', notes = 'Call on Monday.' where id = app;
  perform pg_temp.record('“Add to a job”, the status and the notes still work', (select status || ': ' || notes from public.applications where id = app) = 'shortlisted: Call on Monday.');
  begin
    insert into public.applications (workspace_id, job_id, candidate_id, score) values (ws, job, zara, 100);
    done := done || 'added someone with a score; ';
  exception when insufficient_privilege then null; end;
  begin
    update public.applications set score = 100, score_label = 'strong' where id = app;
    done := done || 'changed a score; ';
  exception when insufficient_privilege then null; end;
  begin
    update public.applications set relevant_years = 9 where id = app;
    done := done || 'changed the years that count; ';
  exception when insufficient_privilege then null; end;
  begin
    update public.applications set candidate_id = zara where id = app;
    done := done || 'moved a score to someone else; ';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.applications where id = app;
    done := done || 'deleted a score; ';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.requirement_results (workspace_id, application_id, requirement_id, result) values (ws, app, req, 'met');
    done := done || 'added a result; ';
  exception when insufficient_privilege then null; end;
  begin
    update public.requirement_results set result = 'met';
    done := done || 'changed a result; ';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.requirement_results;
    done := done || 'deleted a result; ';
  exception when insufficient_privilege then null; end;
  begin
    update public.candidates set skills = '{React}' where id = hira;
    done := done || 'changed someone''s skills; ';
  exception when insufficient_privilege then null; end;
  begin
    update public.candidates set full_name = 'Changed' where id = hira;
    done := done || 'changed someone''s name; ';
  exception when insufficient_privilege then null; end;
  begin
    update public.cv_readings set status = 'waiting';
    done := done || 'changed the reading list; ';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.cv_readings (workspace_id, candidate_id, cv_file_id) select ws, f.candidate_id, f.id from public.cv_files f limit 1;
    done := done || 'added to the reading list; ';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.cv_readings;
    done := done || 'deleted from the reading list; ';
  exception when insufficient_privilege then null; end;
  begin
    perform q.answer from public.cv_readings q;
    done := done || 'read the AI''s own answer; ';
  exception when insufficient_privilege then null; end;
  begin
    update public.ai_keys set held_until = null;
    done := done || 'changed why reading waits; ';
  exception when insufficient_privilege then null; end;
  perform pg_temp.record('Nobody can change scores, results, details or the reading list directly', done = '', coalesce(nullif(done, ''), 'Everything was refused.'));
  done := '';
  begin perform public.unsorted_cv_files(ws, 5); done := done || 'unsorted_cv_files '; exception when insufficient_privilege then null; end;
  begin perform public.queue_readings(ws, '[]'); done := done || 'queue_readings '; exception when insufficient_privilege then null; end;
  begin perform public.claim_readings(ws, 1, 1, true); done := done || 'claim_readings '; exception when insufficient_privilege then null; end;
  begin perform public.release_readings(ws, t, '{}', null, null, null, k); done := done || 'release_readings '; exception when insufficient_privilege then null; end;
  begin perform public.save_reading(ws, i1, t, '{}'); done := done || 'save_reading '; exception when insufficient_privilege then null; end;
  begin perform public.retry_readings(ws, null); done := done || 'retry_readings '; exception when insufficient_privilege then null; end;
  begin perform public.reading_progress(ws); done := done || 'reading_progress '; exception when insufficient_privilege then null; end;
  begin perform public.read_ai_key(ws); done := done || 'read_ai_key '; exception when insufficient_privilege then null; end;
  begin perform public.save_ai_key(ws, 'anthropic', made_up); done := done || 'save_ai_key (as a recruiter) '; exception when insufficient_privilege then null; end;
  perform pg_temp.record('People can''t call the server''s functions or read the key', done = '', coalesce(nullif(done, ''), 'Everything was refused.'));
  select count(*) into n from public.cv_readings q where q.workspace_id = ws;
  perform pg_temp.record('They can see how far each CV is', n > 0, format('%s lines.', n));
  perform pg_temp.act_as(bilal);
  select count(*) into n from public.cv_readings q where q.workspace_id = ws;
  perform pg_temp.record('Another company can''t', n = 0);

  -- Removing the key keeps what was read
  perform pg_temp.act_as(ayesha);
  delete from public.ai_keys where workspace_id = ws;
  perform pg_temp.act_as_test();
  perform pg_temp.record('Removing the key keeps what was read, and deletes the key itself', (select city from public.candidates where id = sana) = 'Karachi'
    and not exists (select 1 from private.secrets where workspace_id = ws and kind = 'ai_key'));
  perform pg_temp.act_as_server();
  perform public.delete_workspace(ws, ayesha);
  select count(*) into n from public.cv_readings q where q.workspace_id = ws;
  perform pg_temp.act_as_test();
  perform pg_temp.record('Deleting the workspace deletes the reading list too', n = 0);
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

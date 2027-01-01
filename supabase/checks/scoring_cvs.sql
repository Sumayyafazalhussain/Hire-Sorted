-- HireSorted: check how people are scored for a job, and who may write the
-- results.
--
-- Covers a double click and two tabs, an old ticket, three tries, the free
-- plan's limit, a requirement that's added, changed, moved or removed (also
-- while people are being scored), a new job title, a newer CV, closed jobs,
-- two companies, and what people can't change directly in the database.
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

-- A person whose CV was read, with one job in it. Gives back the person.
create function pg_temp.person(p_ws uuid, p_name text, p_read boolean default true)
returns uuid language plpgsql as $$
declare
  v_person uuid;
begin
  insert into public.candidates (workspace_id, full_name, email, phone, details_from, work_history)
  values (p_ws, p_name, lower(replace(p_name, ' ', '.')) || '@example.com', '0300-1234567', 'cv',
    '[{"title": "Accountant", "company": "Gulberg Traders", "start": "2022-01", "end": null, "current": true}]')
  returning id into v_person;
  if p_read then perform pg_temp.cv(p_ws, v_person); end if;
  return v_person;
end;
$$;

-- Another CV of this person, which was read and is now the one that's shown.
create function pg_temp.cv(p_ws uuid, p_person uuid)
returns uuid language plpgsql as $$
declare
  v_file uuid;
  v_reading uuid;
begin
  insert into public.cv_files (workspace_id, candidate_id, storage_path, file_name, file_type, size_bytes, source, sha256)
  values (p_ws, p_person, p_ws || '/cvs/' || gen_random_uuid() || '.pdf', 'CV.pdf', 'pdf', 1200, 'upload', md5(gen_random_uuid()::text) || md5(gen_random_uuid()::text))
  returning id into v_file;
  update public.cv_readings set shown = false where workspace_id = p_ws and candidate_id = p_person;
  insert into public.cv_readings (workspace_id, candidate_id, cv_file_id, status, shown, finished_at)
  values (p_ws, p_person, v_file, 'done', true, now()) returning id into v_reading;
  return v_reading;
end;
$$;

-- The requirements the app lets the AI check. Here: all but spoken English.
create function pg_temp.for_ai(p_ws uuid)
returns uuid[] language sql as $$
  select coalesce(array_agg(id), '{}') from public.job_requirements where workspace_id = p_ws and label <> 'Spoken English';
$$;

-- What the server saves for one person: one result for each requirement that was asked.
create function pg_temp.answer(p_item jsonb, p_result text, p_for_ai uuid[], p_jobs boolean default true)
returns jsonb language sql as $$
  select jsonb_build_object('reading', p_item -> 'reading', 'title', p_item -> 'title',
    'seen', (select coalesce(jsonb_agg(q -> 'id'), '[]') from jsonb_array_elements(p_item -> 'requirements') q),
    'results', (select coalesce(jsonb_agg(jsonb_build_object('requirement', q -> 'id', 'label', q -> 'label', 'result', p_result, 'evidence', case when p_result in ('met', 'partly') then 'Line about ' || (q ->> 'label') end)), '[]')
      from jsonb_array_elements(p_item -> 'requirements') q where (q ->> 'id')::uuid = any (p_for_ai) and not p_item -> 'have' ? (q ->> 'id')),
    'relevant_work', case when p_jobs then p_item -> 'work' end, 'from_scan', false, 'provider', 'google', 'model', 'test-model');
$$;

-- "Excel:met QuickBooks:missing" for one person in one job.
create function pg_temp.seen(p_job uuid, p_person uuid)
returns text language sql as $$
  select coalesce(string_agg(q.label || ':' || x.result, ' ' order by q.label), '')
  from public.applications a
  join public.requirement_results x on x.application_id = a.id
  join public.job_requirements q on q.id = x.requirement_id
  where a.job_id = p_job and a.candidate_id = p_person;
$$;

create function pg_temp.state(p_job uuid, p_person uuid)
returns text language sql as $$
  select s.status from public.scorings s join public.applications a on a.id = s.application_id where a.job_id = p_job and a.candidate_id = p_person;
$$;

-- Saves the job with these requirements, such as "must:Excel,nice:SAP".
create function pg_temp.save(p_ws uuid, p_job uuid, p_title text, p_requirements text)
returns void language sql as $$
  select public.save_job(p_ws, p_job, false, 'ACC-01', p_title, 'Lahore', 'Keep our books.', 1, 2,
    (select jsonb_agg(jsonb_build_object('kind', split_part(one, ':', 1), 'label', split_part(one, ':', 2)) order by n)
     from unnest(string_to_array(p_requirements, ',')) with ordinality as t (one, n)));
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
  shut uuid;
  ravi_job uuid;
  excel uuid;
  hira uuid;
  zara uuid;
  omar uuid;
  sana uuid;
  ravi_person uuid;
  k timestamptz;
  r jsonb;
  r2 jsonb;
  one jsonb;
  two jsonb;
  t uuid;
  n bigint;
  v text;
  s public.scorings;
  done text := '';
  made_up constant text := 'AIzaMadeUpForTheTestOnly000000000000000';
begin
  perform pg_temp.act_as(bilal);
  ravi := public.create_workspace('Ravi Textiles', 'Textiles', '201–500', 'Pakistan', 'Bilal Chaudhry');
  insert into public.jobs (workspace_id, code, title, city, description, min_years, max_years)
  values (ravi, 'ACC-01', 'Accountant', 'Lahore', 'Keep our books.', 1, 2) returning id into ravi_job;
  insert into public.job_requirements (workspace_id, job_id, label, kind, position) values (ravi, ravi_job, 'Excel', 'must', 0);
  perform pg_temp.act_as(ayesha);
  ws := public.create_workspace('Chenab Logistics', 'Logistics and transport', '51–200', 'Pakistan', 'Ayesha Siddiqui');
  insert into public.jobs (workspace_id, code, title, city, description, min_years, max_years)
  values (ws, 'ACC-01', 'Accountant', 'Lahore', 'Keep our books.', 1, 2) returning id into job;
  insert into public.jobs (workspace_id, code, title, city, description, min_years, max_years, status)
  values (ws, 'OLD-01', 'Bookkeeper', 'Lahore', 'Closed.', 1, 2, 'closed') returning id into shut;
  insert into public.job_requirements (workspace_id, job_id, label, kind, position) values (ws, shut, 'Excel', 'must', 0);
  perform pg_temp.save(ws, job, 'Accountant', 'must:Excel,must:Spoken English,nice:SAP');
  select id into excel from public.job_requirements where job_id = job and label = 'Excel';
  perform pg_temp.act_as_test();
  insert into public.members (workspace_id, user_id, role, full_name) values (ws, hina, 'recruiter', 'Hina Javed');
  perform pg_temp.act_as_server();
  hira := pg_temp.person(ws, 'Hira Baig');
  zara := pg_temp.person(ws, 'Zara Sheikh');
  omar := pg_temp.person(ws, 'Omar Khan', false);
  sana := pg_temp.person(ws, 'Sana Tariq');
  ravi_person := pg_temp.person(ravi, 'Ravi Person');
  insert into public.applications (workspace_id, job_id, candidate_id) values (ws, job, hira), (ws, job, zara), (ws, job, omar), (ws, shut, sana), (ravi, ravi_job, ravi_person);

  -- The list
  perform public.queue_scores(ws, pg_temp.for_ai(ws));
  perform public.queue_scores(ws, pg_temp.for_ai(ws));
  perform pg_temp.record('People in an open job whose CV was read go in the list, once', pg_temp.state(job, hira) = 'waiting' and pg_temp.state(job, zara) = 'waiting'
    and (select count(*) from public.scorings) = 3);
  perform pg_temp.record('Someone whose CV wasn''t read isn''t in it', pg_temp.state(job, omar) is null);
  perform pg_temp.record('A closed job waits until HR asks', pg_temp.state(shut, sana) = 'paused');
  perform pg_temp.record('Another company''s people aren''t touched', not exists (select 1 from public.scorings where workspace_id = ravi));
  r := public.claim_scores(ws, 5, 60, false);
  perform pg_temp.record('Without a key nothing is given out', r = '{"answer": "no-key"}', r::text);

  perform pg_temp.act_as(ayesha);
  perform public.save_ai_key(ws, 'google', made_up);
  perform pg_temp.act_as_server();
  select added_at into k from public.ai_keys where workspace_id = ws;

  -- One worker
  r := public.claim_scores(ws, 1, 60, false);
  t := (r ->> 'ticket')::uuid;
  one := r #> '{items,0}';
  r2 := public.claim_scores(ws, 5, 60, true);
  perform pg_temp.record('A second tab gets nothing while the first one works', r2 ->> 'answer' = 'busy' and jsonb_array_length(r -> 'items') = 1, r2::text);
  perform pg_temp.record('The server gets the CV, the title, the requirements and the jobs in the CV', one ->> 'title' = 'Accountant' and jsonb_array_length(one -> 'requirements') = 3
    and one -> 'have' = '[]' and one ->> 'compared' = 'false' and one #>> '{work,0,company}' = 'Gulberg Traders' and one #>> '{file,file_type}' = 'pdf', one::text);
  perform pg_temp.record('A wrong ticket, or another company''s request, saves nothing', public.save_scores(ws, (one ->> 'id')::uuid, gen_random_uuid(), pg_temp.answer(one, 'met', pg_temp.for_ai(ws))) = 'gone'
    and public.save_scores(ravi, (one ->> 'id')::uuid, t, pg_temp.answer(one, 'met', pg_temp.for_ai(ws))) = 'gone' and not exists (select 1 from public.requirement_results));
  v := public.save_scores(ws, (one ->> 'id')::uuid, t, pg_temp.answer(one, 'met', pg_temp.for_ai(ws)));
  select * into s from public.scorings where application_id = (one ->> 'id')::uuid;
  perform pg_temp.record('The results are saved with their proof', v = 'saved' and s.status = 'done' and s.reading_id = (one ->> 'reading')::uuid and s.compared_title = 'Accountant'
    and s.relevant_work #>> '{0,company}' = 'Gulberg Traders' and (select count(*) from public.requirement_results where application_id = s.application_id and result = 'met' and evidence like 'Line about%') = 2, v);
  perform pg_temp.record('No score, label or status is written', (select score is null and score_label is null and experience_label is null and status = 'new' from public.applications where id = s.application_id));
  perform pg_temp.record('Saving again does nothing', public.save_scores(ws, s.application_id, t, pg_temp.answer(one, 'missing', pg_temp.for_ai(ws))) = 'gone' and not exists (select 1 from public.requirement_results where result = 'missing'));
  r := public.scoring_progress(ws);
  perform pg_temp.record('“Scoring 1 of 2”: one done, one left, only in this job', jsonb_array_length(r) = 1 and r #>> '{0,left}' = '1' and r #>> '{0,scored}' = '1' and r #>> '{0,job}' = job::text, r::text);

  -- A requirement is changed while someone is being scored
  r := public.claim_scores(ws, 1, 60, false);
  t := (r ->> 'ticket')::uuid;
  two := r #> '{items,0}';
  perform pg_temp.act_as(ayesha);
  perform pg_temp.save(ws, job, 'Accountant', 'must:Excel,must:Spoken English,nice:Oracle');
  perform pg_temp.act_as_server();
  v := public.save_scores(ws, (two ->> 'id')::uuid, t, pg_temp.answer(two, 'met', pg_temp.for_ai(ws) || array(select (q ->> 'id')::uuid from jsonb_array_elements(two -> 'requirements') q where q ->> 'label' = 'SAP')));
  perform pg_temp.record('Changed while scoring: the old requirement isn''t saved, and the new one is still to check', v = 'more'
    and (select string_agg(q.label, ',') from public.requirement_results x join public.job_requirements q on q.id = x.requirement_id where x.application_id = (two ->> 'id')::uuid) = 'Excel', v);
  r := public.claim_scores(ws, 5, 60, false);
  perform pg_temp.record('Then only the new requirement is asked, without comparing the jobs again', r #>> '{items,0,id}' = two ->> 'id' and jsonb_array_length(r -> 'items') = 1 and r #> '{items,0,have}' = jsonb_build_array(excel) and r #>> '{items,0,compared}' = 'true', r::text);
  v := public.save_scores(ws, (two ->> 'id')::uuid, (r ->> 'ticket')::uuid, pg_temp.answer(r #> '{items,0}', 'partly', pg_temp.for_ai(ws), false));
  select * into s from public.scorings where application_id = (two ->> 'id')::uuid;
  perform pg_temp.record('It''s complete, and the relevant jobs stay', v = 'saved' and jsonb_array_length(s.relevant_work) = 1 and s.compared_title = 'Accountant' and (select count(*) from public.requirement_results where application_id = s.application_id) = 2, v);

  -- The one who was finished before waits until HR asks
  perform public.queue_scores(ws, pg_temp.for_ai(ws));
  perform pg_temp.record('Someone who had a score waits until HR asks', (select status from public.scorings where application_id = (one ->> 'id')::uuid) = 'paused' and public.claim_scores(ws, 5, 60, true) ->> 'answer' = 'idle');
  n := public.start_scores(ravi, pg_temp.for_ai(ravi), job, null, false);
  perform pg_temp.record('Another company can''t start it', n = 0 and not exists (select 1 from public.scorings where workspace_id = ws and status = 'waiting'));
  n := public.start_scores(ws, pg_temp.for_ai(ws), job, null, true);
  r := public.claim_scores(ws, 5, 60, false);
  perform pg_temp.record('HR asks: one person, one requirement', n = 1 and jsonb_array_length(r -> 'items') = 1 and r #>> '{items,0,id}' = one ->> 'id' and r #> '{items,0,have}' = jsonb_build_array(excel), format('%s started.', n));
  perform public.save_scores(ws, (one ->> 'id')::uuid, (r ->> 'ticket')::uuid, pg_temp.answer(r #> '{items,0}', 'check', pg_temp.for_ai(ws), false));
  perform pg_temp.record('“Check” is saved without proof', (select count(*) from public.requirement_results where application_id = (one ->> 'id')::uuid and result = 'check' and evidence is null) = 1);

  -- Moved, removed, put back, and only what a CV can't prove
  perform pg_temp.act_as(ayesha);
  perform pg_temp.save(ws, job, 'Accountant', 'must:Oracle,must:Excel,nice:Spoken English');
  perform pg_temp.act_as_server();
  perform public.queue_scores(ws, pg_temp.for_ai(ws));
  perform pg_temp.record('Moving requirements keeps the results and asks nothing', pg_temp.state(job, hira) = 'done' and pg_temp.state(job, zara) = 'done' and pg_temp.seen(job, hira) like 'Excel:met Oracle:%');
  perform pg_temp.act_as(ayesha);
  perform pg_temp.save(ws, job, 'Accountant', 'must:Excel,nice:Spoken English,nice:Good communication');
  perform pg_temp.act_as_server();
  perform public.queue_scores(ws, array(select id from public.job_requirements where job_id = job and label = 'Excel'));
  perform pg_temp.record('Removing one, or adding one for the interview, asks nothing', pg_temp.state(job, hira) = 'done' and pg_temp.state(job, zara) = 'done' and pg_temp.seen(job, hira) = 'Excel:met', pg_temp.seen(job, hira));
  perform pg_temp.act_as(ayesha);
  perform pg_temp.save(ws, job, 'Accountant', 'must:Advanced Excel');
  perform pg_temp.act_as_server();
  perform public.queue_scores(ws, pg_temp.for_ai(ws));
  perform pg_temp.record('Other words: the old result is gone and waits for HR', pg_temp.state(job, hira) = 'paused' and pg_temp.seen(job, hira) = '');
  perform pg_temp.act_as(ayesha);
  perform pg_temp.save(ws, job, 'Accountant', 'must:Excel');
  update public.job_requirements set label = 'EXCEL ' where job_id = job;
  perform pg_temp.act_as_server();
  perform public.start_scores(ws, pg_temp.for_ai(ws), job, array[hira], false);
  perform pg_temp.record('HR can ask for one person only', pg_temp.state(job, hira) = 'waiting' and pg_temp.state(job, zara) = 'paused');
  r := public.claim_scores(ws, 5, 60, false);
  perform public.save_scores(ws, (r #>> '{items,0,id}')::uuid, (r ->> 'ticket')::uuid, pg_temp.answer(r #> '{items,0}', 'met', pg_temp.for_ai(ws), false));
  perform pg_temp.act_as(ayesha);
  update public.job_requirements set label = 'Excel' where job_id = job;
  v := pg_temp.seen(job, hira);
  update public.job_requirements set label = 'Word' where job_id = job;
  perform pg_temp.record('Changing the words directly in the table removes the old result too, other capitals don''t', v = 'Excel:met' and pg_temp.seen(job, hira) = '', v);
  perform pg_temp.save(ws, job, 'Accountant', 'must:Excel');
  perform pg_temp.act_as_server();
  perform public.start_scores(ws, pg_temp.for_ai(ws), job, null, false);
  for i in 1..2 loop
    r := public.claim_scores(ws, 1, 60, false);
    perform public.save_scores(ws, (r #>> '{items,0,id}')::uuid, (r ->> 'ticket')::uuid, pg_temp.answer(r #> '{items,0}', 'met', pg_temp.for_ai(ws), false));
  end loop;
  perform pg_temp.record('Both are complete again', pg_temp.state(job, hira) = 'done' and pg_temp.state(job, zara) = 'done');

  -- Another job title
  perform pg_temp.act_as(ayesha);
  perform pg_temp.save(ws, job, 'Senior Accountant', 'must:Excel');
  perform pg_temp.act_as_server();
  perform public.queue_scores(ws, pg_temp.for_ai(ws));
  v := pg_temp.state(job, hira);
  perform public.start_scores(ws, pg_temp.for_ai(ws), job, null, true);
  r := public.claim_scores(ws, 5, 60, false);
  perform pg_temp.record('Another title: HR is asked, the results stay, and only the jobs are compared', v = 'paused' and jsonb_array_length(r -> 'items') = 2 and r #> '{items,0,have}' = (select jsonb_agg(id) from public.job_requirements where job_id = job)
    and r #>> '{items,0,compared}' = 'false' and pg_temp.seen(job, hira) = 'Excel:met', v);
  perform pg_temp.act_as(ayesha);
  perform pg_temp.save(ws, job, 'Chief Accountant', 'must:Excel');
  perform pg_temp.act_as_server();
  v := public.save_scores(ws, (r #>> '{items,0,id}')::uuid, (r ->> 'ticket')::uuid, pg_temp.answer(r #> '{items,0}', 'met', pg_temp.for_ai(ws)));
  perform pg_temp.record('The title changed again meanwhile: it''s compared again', v = 'more', v);
  v := public.save_scores(ws, (r #>> '{items,1,id}')::uuid, (r ->> 'ticket')::uuid, pg_temp.answer(r #> '{items,1}', 'met', pg_temp.for_ai(ws)));
  r := public.claim_scores(ws, 5, 60, false);
  for i in 0..1 loop
    perform public.save_scores(ws, (r #>> array['items', i::text, 'id'])::uuid, (r ->> 'ticket')::uuid, pg_temp.answer(r #> array['items', i::text], 'met', pg_temp.for_ai(ws)));
  end loop;
  perform pg_temp.record('Then everyone is complete', (select count(*) from public.scorings where job_id = job and status = 'done' and compared_title = 'Chief Accountant') = 2);

  -- A newer CV
  perform pg_temp.cv(ws, hira);
  perform public.queue_scores(ws, pg_temp.for_ai(ws));
  perform pg_temp.record('A newer CV is scored by itself, and the old results stay until then', pg_temp.state(job, hira) = 'waiting' and pg_temp.seen(job, hira) = 'Excel:met');
  r := public.claim_scores(ws, 5, 60, false);
  perform pg_temp.record('Everything is asked again', r #> '{items,0,have}' = '[]' and r #>> '{items,0,compared}' = 'false', r::text);
  perform pg_temp.cv(ws, hira);
  v := public.save_scores(ws, (r #>> '{items,0,id}')::uuid, (r ->> 'ticket')::uuid, pg_temp.answer(r #> '{items,0}', 'missing', pg_temp.for_ai(ws)));
  perform pg_temp.record('An even newer CV came meanwhile: nothing is saved, and it''s checked with that one', v = 'again' and pg_temp.seen(job, hira) = 'Excel:met' and pg_temp.state(job, hira) = 'waiting', v);
  r := public.claim_scores(ws, 5, 60, false);
  v := public.save_scores(ws, (r #>> '{items,0,id}')::uuid, (r ->> 'ticket')::uuid, pg_temp.answer(r #> '{items,0}', 'partly', pg_temp.for_ai(ws)));
  perform pg_temp.record('All the results are from the newest CV', v = 'saved' and pg_temp.seen(job, hira) = 'Excel:partly' and (select s2.reading_id = q.id from public.scorings s2 join public.applications a on a.id = s2.application_id join public.cv_readings q on q.candidate_id = a.candidate_id and q.shown where a.candidate_id = hira), v);

  -- Three tries
  perform pg_temp.cv(ws, omar);
  perform public.queue_scores(ws, pg_temp.for_ai(ws));
  perform pg_temp.record('Someone goes in the list as soon as their CV was read', pg_temp.state(job, omar) = 'waiting');
  for i in 1..3 loop
    r := public.claim_scores(ws, 5, 60, false);
    perform public.release_scores(ws, (r ->> 'ticket')::uuid, array[(r #>> '{items,0,id}')::uuid], 'answer', null, null, k);
    perform public.queue_scores(ws, pg_temp.for_ai(ws));
  end loop;
  perform pg_temp.record('After three tries it stops, and says why', pg_temp.state(job, omar) = 'failed' and public.claim_scores(ws, 5, 60, true) ->> 'answer' = 'idle' and exists (select 1 from public.scorings where status = 'failed' and problem = 'answer'));
  n := public.start_scores(ws, pg_temp.for_ai(ws), job, array[omar], false);
  perform pg_temp.record('“Try again” gives three new tries', n = 1 and pg_temp.state(job, omar) = 'waiting' and not exists (select 1 from public.scorings where workspace_id = ws and status = 'waiting' and attempts > 0));
  for i in 1..3 loop
    r := public.claim_scores(ws, 5, 60, false);
    update public.scorings set work_until = now() - interval '1 second' where status = 'working';
  end loop;
  r := public.claim_scores(ws, 5, 60, false);
  perform pg_temp.record('Cut off three times: it stops too', r ->> 'answer' = 'idle' and pg_temp.state(job, omar) = 'failed', r::text);
  perform pg_temp.cv(ws, omar);
  perform public.queue_scores(ws, pg_temp.for_ai(ws));
  perform pg_temp.record('A newer CV starts again by itself', pg_temp.state(job, omar) = 'waiting');

  -- The free plan's limit
  r := public.claim_scores(ws, 5, 60, false);
  perform public.release_scores(ws, (r ->> 'ticket')::uuid, array[(r #>> '{items,0,id}')::uuid], null, 'limit', 40000, k);
  r2 := public.claim_scores(ws, 5, 60, false);
  perform pg_temp.record('At the limit everyone waits, it says how long, and it isn''t a try', r2 ->> 'answer' = 'held' and r2 ->> 'reason' = 'limit' and (r2 ->> 'seconds')::int between 39990 and 40000
    and (select attempts from public.scorings where workspace_id = ws and status = 'waiting') = 0 and pg_temp.seen(job, zara) = 'Excel:met', r2::text);
  perform pg_temp.record('Reading CVs goes on meanwhile', (select held_until is null from public.ai_keys where workspace_id = ws));
  r := public.claim_scores(ws, 5, 60, true);
  perform pg_temp.record('“Try again now” works', r ->> 'answer' = 'work');
  perform public.release_scores(ws, (r ->> 'ticket')::uuid, array[(r #>> '{items,0,id}')::uuid], null, 'key', null, k);
  r := public.claim_scores(ws, 5, 60, false);
  perform pg_temp.act_as(ayesha);
  perform public.save_ai_key(ws, 'google', made_up || '1');
  perform pg_temp.act_as_server();
  r2 := public.claim_scores(ws, 5, 60, false);
  perform pg_temp.record('A wrong key waits for a new one, and a new one starts at once', r = '{"answer": "held", "reason": "key", "seconds": null}' and r2 ->> 'answer' = 'work', r::text);

  -- Deleted while it's scored
  delete from public.candidates where id = omar;
  perform pg_temp.record('Deleted while it''s scored: nothing is saved', public.save_scores(ws, (r2 #>> '{items,0,id}')::uuid, (r2 ->> 'ticket')::uuid, pg_temp.answer(r2 #> '{items,0}', 'met', pg_temp.for_ai(ws))) = 'gone' and public.claim_scores(ws, 5, 60, true) ->> 'answer' = 'idle');

  -- Closed jobs
  n := public.start_scores(ws, pg_temp.for_ai(ws), shut, null, true);
  perform pg_temp.record('“Check again” in a closed job doesn''t start people who never had a score', n = 0 and pg_temp.state(shut, sana) = 'paused');
  n := public.start_scores(ws, pg_temp.for_ai(ws), shut, null, false);
  perform public.queue_scores(ws, pg_temp.for_ai(ws));
  r := public.claim_scores(ws, 5, 60, false);
  perform pg_temp.record('“Score 1 person” does', n = 1 and r #>> '{items,0,title}' = 'Bookkeeper', r ->> 'answer');
  perform public.save_scores(ws, (r #>> '{items,0,id}')::uuid, (r ->> 'ticket')::uuid, pg_temp.answer(r #> '{items,0}', 'met', pg_temp.for_ai(ws)));
  perform pg_temp.cv(ws, sana);
  perform public.queue_scores(ws, pg_temp.for_ai(ws));
  v := pg_temp.state(shut, sana);
  perform pg_temp.act_as(ayesha);
  update public.jobs set status = 'open' where id = shut;
  perform pg_temp.act_as_server();
  perform public.queue_scores(ws, pg_temp.for_ai(ws));
  perform pg_temp.record('A newer CV in a closed job waits, and goes on when the job is open again', v = 'paused' and pg_temp.state(shut, sana) = 'waiting', v);

  -- A file with a virus
  update public.cv_files f set scan_status = 'infected', virus_scanned_at = now() where f.candidate_id = sana;
  r := public.claim_scores(ws, 5, 60, false);
  perform pg_temp.record('A file with a virus isn''t given out', r ->> 'answer' = 'idle' and pg_temp.state(shut, sana) = 'failed', r::text);

  -- What people can do themselves
  perform pg_temp.act_as(hina);
  select count(*) into n from public.scorings q where q.workspace_id = ws and q.status = 'done';
  perform pg_temp.record('Members see how far it is, and the results', n = 2 and exists (select 1 from public.requirement_results r2 where r2.evidence is not null), format('%s done.', n));
  begin insert into public.scorings (workspace_id, application_id, job_id) select workspace_id, id, job_id from public.applications limit 1; done := done || 'added a scoring; '; exception when insufficient_privilege then null; end;
  begin update public.scorings set status = 'done'; done := done || 'changed a scoring; '; exception when insufficient_privilege then null; end;
  begin delete from public.scorings; done := done || 'deleted scorings; '; exception when insufficient_privilege then null; end;
  begin update public.requirement_results set result = 'met'; done := done || 'changed a result; '; exception when insufficient_privilege then null; end;
  begin insert into public.requirement_results (workspace_id, application_id, requirement_id, result) select ws, a.id, excel, 'met' from public.applications a limit 1; done := done || 'added a result; '; exception when insufficient_privilege then null; end;
  begin delete from public.requirement_results; done := done || 'deleted results; '; exception when insufficient_privilege then null; end;
  begin update public.applications set score = 100; done := done || 'changed a score; '; exception when insufficient_privilege then null; end;
  begin update public.ai_keys set score_held_until = null; done := done || 'changed why scoring waits; '; exception when insufficient_privilege then null; end;
  begin perform q.ticket from public.scorings q; done := done || 'read the tickets; '; exception when insufficient_privilege then null; end;
  perform pg_temp.record('Nobody can change results, scores or the list directly', done = '', coalesce(nullif(done, ''), 'Everything was refused.'));
  done := '';
  begin perform public.queue_scores(ws, '{}'); done := done || 'queue_scores '; exception when insufficient_privilege then null; end;
  begin perform public.start_scores(ws, '{}', job, null, false); done := done || 'start_scores '; exception when insufficient_privilege then null; end;
  begin perform public.claim_scores(ws, 1, 1, true); done := done || 'claim_scores '; exception when insufficient_privilege then null; end;
  begin perform public.release_scores(ws, t, '{}', null, null, null, k); done := done || 'release_scores '; exception when insufficient_privilege then null; end;
  begin perform public.save_scores(ws, hira, t, '{}'); done := done || 'save_scores '; exception when insufficient_privilege then null; end;
  begin perform public.scoring_progress(ws); done := done || 'scoring_progress '; exception when insufficient_privilege then null; end;
  perform pg_temp.record('People can''t call the server''s functions', done = '', coalesce(nullif(done, ''), 'Everything was refused.'));
  perform pg_temp.act_as(bilal);
  perform pg_temp.record('Another company sees nothing of it', (select count(*) from public.scorings where workspace_id = ws) + (select count(*) from public.requirement_results where workspace_id = ws) = 0);

  -- Removing things
  perform pg_temp.act_as(ayesha);
  delete from public.ai_keys where workspace_id = ws;
  perform pg_temp.record('Removing the key keeps the results', pg_temp.seen(job, zara) = 'Excel:met');
  perform pg_temp.act_as_server();
  perform public.delete_workspace(ws, ayesha);
  perform pg_temp.record('Deleting the workspace deletes the list and the results', not exists (select 1 from public.scorings where workspace_id = ws) and not exists (select 1 from public.requirement_results where workspace_id = ws));
  perform pg_temp.act_as_test();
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

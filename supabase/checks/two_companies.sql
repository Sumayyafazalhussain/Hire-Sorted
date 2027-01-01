-- HireSorted: check that two companies can't see each other's data.
--
-- Run it in the Supabase SQL editor (or with the MCP execute_sql tool) after
-- the migrations. It makes two invented companies, tries what each person
-- should and shouldn't be able to do, and then undoes everything: the last
-- step always stops with an error that lists the results, which cancels every
-- change the test made. Nothing is left in the database.
--
-- The people and companies are invented:
--   Ayesha Siddiqui, admin of Chenab Logistics
--   Bilal Chaudhry, admin of Ravi Textiles
--   Hina Javed, recruiter at Chenab Logistics

begin;

create temp table test_results (
  n bigint generated always as identity,
  check_name text not null,
  passed boolean not null,
  detail text
) on commit drop;

create temp table test_ids (
  name text primary key,
  id uuid not null
) on commit drop;

create function pg_temp.record(p_check text, p_passed boolean, p_detail text default null)
returns void language sql security definer as $$
  insert into pg_temp.test_results (check_name, passed, detail)
  values (p_check, coalesce(p_passed, false), p_detail);
$$;

create function pg_temp.remember(p_name text, p_id uuid)
returns void language sql security definer as $$
  insert into pg_temp.test_ids (name, id) values (p_name, p_id)
  on conflict (name) do update set id = excluded.id;
$$;

create function pg_temp.id(p_name text)
returns uuid language sql stable security definer as $$
  select id from pg_temp.test_ids where name = p_name;
$$;

-- Act as a signed-in person, a signed-out visitor, the server, or the test itself.
create function pg_temp.act_as(p_user uuid)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

create function pg_temp.act_as_visitor()
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  execute 'set local role anon';
end;
$$;

create function pg_temp.act_as_server()
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role": "service_role"}', true);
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

-- ---------------------------------------------------------------------------
-- The invented people
-- ---------------------------------------------------------------------------

insert into auth.users (id, email, aud, role) values
  ('a0000000-0000-4000-8000-00000000000a', 'ayesha@chenab-logistics.example', 'authenticated', 'authenticated'),
  ('b0000000-0000-4000-8000-00000000000b', 'bilal@ravi-textiles.example', 'authenticated', 'authenticated'),
  ('c0000000-0000-4000-8000-00000000000c', 'hina@chenab-logistics.example', 'authenticated', 'authenticated');

select pg_temp.remember('ayesha', 'a0000000-0000-4000-8000-00000000000a');
select pg_temp.remember('bilal', 'b0000000-0000-4000-8000-00000000000b');
select pg_temp.remember('hina', 'c0000000-0000-4000-8000-00000000000c');

-- ---------------------------------------------------------------------------
-- Ayesha sets up Chenab Logistics, the way the app will
-- ---------------------------------------------------------------------------

do $$
declare
  v_ws uuid;
  v_job uuid;
  v_req uuid;
  v_cand uuid;
  v_app uuid;
  v_msg uuid;
  v_import uuid;
  v_twin uuid;
begin
  perform pg_temp.act_as(pg_temp.id('ayesha'));
  v_ws := public.create_workspace('Chenab Logistics', 'Logistics and transport', '51–200', 'Pakistan', 'Ayesha Siddiqui');

  insert into public.jobs (workspace_id, code, title, city, description, min_years, max_years)
  values (v_ws, 'MERN-01', 'MERN Stack Developer', 'Lahore', 'Build and look after our web apps.', 2, 4)
  returning id into v_job;

  insert into public.job_requirements (workspace_id, job_id, label, kind, position)
  values (v_ws, v_job, 'React', 'must', 0)
  returning id into v_req;

  -- People and their files come from the server only.
  perform pg_temp.act_as_server();
  insert into public.candidates (workspace_id, full_name, email, city)
  values (v_ws, 'Hira Baig', 'hira.baig@example.com', 'Lahore')
  returning id into v_cand;
  insert into public.cv_files (workspace_id, candidate_id, storage_path, file_name, file_type, size_bytes, source, extracted_text)
  values (v_ws, v_cand, v_ws || '/cvs/hira.pdf', 'Hira_Baig_CV.pdf', 'pdf', 120000, 'upload', 'Hira Baig, React developer');
  insert into storage.objects (bucket_id, name) values ('cv-files', v_ws || '/cvs/hira.pdf');
  insert into public.import_jobs (workspace_id, job_id, source, total) values (v_ws, v_job, 'inbox', 1) returning id into v_import;
  insert into public.import_items (workspace_id, import_id, file_name, position) values (v_ws, v_import, 'Hira_Baig_CV.pdf', 1);
  insert into public.candidates (workspace_id, full_name, email) values (v_ws, 'Hira M. Baig', 'hira.m.baig@example.com')
  returning id into v_twin;
  insert into public.possible_duplicates (workspace_id, candidate_id, other_id, reason)
  values (v_ws, least(v_cand, v_twin), greatest(v_cand, v_twin), 'phone');
  insert into public.cv_readings (workspace_id, candidate_id, cv_file_id)
  select v_ws, v_cand, f.id from public.cv_files f where f.candidate_id = v_cand;
  perform pg_temp.act_as(pg_temp.id('ayesha'));

  insert into public.applications (workspace_id, job_id, candidate_id)
  values (v_ws, v_job, v_cand)
  returning id into v_app;

  -- Scores and results come from the server too.
  perform pg_temp.act_as_server();
  update public.applications set score = 91, score_label = 'strong' where id = v_app;
  insert into public.requirement_results (workspace_id, application_id, requirement_id, result, evidence)
  values (v_ws, v_app, v_req, 'met', 'Built React dashboards for 3 years.');
  perform pg_temp.act_as(pg_temp.id('ayesha'));

  insert into public.sent_emails (workspace_id, candidate_id, application_id, job_id, job_title, source,
    to_name, to_email, subject, body)
  values (v_ws, v_cand, v_app, v_job, 'MERN Stack Developer', 'own',
    'Hira Baig', 'hira.baig@example.com', 'Interview for MERN Stack Developer', 'Dear Hira, ...');

  insert into public.activity_log (workspace_id, action, target_type, target_id)
  values (v_ws, 'candidate.viewed', 'candidate', v_cand);

  perform public.connect_inbox(v_ws, 'careers@chenab-logistics.example', 'imap.gmail.com', 993, 'chenab-app-password-1');
  perform public.save_ai_key(v_ws, 'anthropic', 'sk-ant-api03-chenabinventedkey000000000x7Qa');

  -- The server loads an email from the inbox.
  perform pg_temp.act_as_server();
  insert into public.inbox_messages (workspace_id, mailbox, fingerprint, from_name, from_email, subject, received_at,
    attachments, job_id, match, outcome, candidate_id)
  values (v_ws, 'careers@chenab-logistics.example', repeat('a', 64), 'Hira Baig', 'hira.baig@example.com', 'Application for MERN-01', now(),
    '[{"name": "Hira_Baig_CV.pdf", "type": "pdf"}]', v_job, 'strong', 'imported', v_cand)
  returning id into v_msg;

  perform pg_temp.act_as_test();
  perform pg_temp.remember('chenab', v_ws);
  perform pg_temp.remember('chenab_job', v_job);
  perform pg_temp.remember('chenab_candidate', v_cand);
  perform pg_temp.remember('chenab_application', v_app);
  perform pg_temp.remember('chenab_email', v_msg);

  -- Hina joins Chenab Logistics as a recruiter (invites come in version 2).
  insert into public.members (workspace_id, user_id, role, full_name)
  values (v_ws, pg_temp.id('hina'), 'recruiter', 'Hina Javed');
end $$;

-- ---------------------------------------------------------------------------
-- Bilal sets up Ravi Textiles
-- ---------------------------------------------------------------------------

do $$
declare
  v_ws uuid;
  v_job uuid;
  v_cand uuid;
begin
  perform pg_temp.act_as(pg_temp.id('bilal'));
  v_ws := public.create_workspace('Ravi Textiles', 'Textiles', '201–500', 'Pakistan', 'Bilal Chaudhry');

  insert into public.jobs (workspace_id, code, title, city, description, min_years, max_years)
  values (v_ws, 'WVR-01', 'Weaving Supervisor', 'Faisalabad', 'Run a weaving shift.', 3, 6)
  returning id into v_job;

  perform pg_temp.act_as_server();
  insert into public.candidates (workspace_id, full_name, email, city)
  values (v_ws, 'Kashif Mehmood', 'kashif.mehmood@example.com', 'Faisalabad')
  returning id into v_cand;
  insert into storage.objects (bucket_id, name) values ('cv-files', v_ws || '/cvs/kashif.pdf');
  perform pg_temp.act_as(pg_temp.id('bilal'));

  insert into public.applications (workspace_id, job_id, candidate_id) values (v_ws, v_job, v_cand);

  perform public.connect_inbox(v_ws, 'jobs@ravi-textiles.example', 'imap.gmail.com', 993, 'ravi-app-password-2');
  perform public.save_ai_key(v_ws, 'google', 'AQ.ravitextilesinventedkey0000Zq9W');

  perform pg_temp.act_as_test();
  perform pg_temp.remember('ravi', v_ws);
  perform pg_temp.remember('ravi_job', v_job);
end $$;

-- ---------------------------------------------------------------------------
-- Checks
-- ---------------------------------------------------------------------------

-- Each company sees only its own workspace.
do $$
declare
  n_a bigint;
  n_b bigint;
  name_a text;
  name_b text;
begin
  perform pg_temp.act_as(pg_temp.id('ayesha'));
  select count(*), max(name) into n_a, name_a from public.workspaces;
  perform pg_temp.act_as(pg_temp.id('bilal'));
  select count(*), max(name) into n_b, name_b from public.workspaces;
  perform pg_temp.act_as_test();
  perform pg_temp.record(
    'Each company sees only its own workspace',
    n_a = 1 and name_a = 'Chenab Logistics' and n_b = 1 and name_b = 'Ravi Textiles',
    format('Ayesha sees %s (%s). Bilal sees %s (%s).', n_a, name_a, n_b, name_b)
  );
end $$;

-- Neither company sees any of the other's rows, in any table or in file storage.
do $$
declare
  t text;
  n bigint;
  chenab uuid := pg_temp.id('chenab');
  ravi uuid := pg_temp.id('ravi');
  tables text[] := array['members', 'jobs', 'job_requirements', 'candidates', 'applications',
    'requirement_results', 'email_connections', 'inbox_messages', 'cv_files', 'import_jobs', 'import_items', 'possible_duplicates', 'cv_readings', 'ai_keys',
    'email_templates', 'sent_emails', 'activity_log'];
  leaks text := '';
  own_missing text := '';
begin
  -- Bilal looks for Chenab Logistics' rows.
  perform pg_temp.act_as(pg_temp.id('bilal'));
  foreach t in array tables loop
    execute format('select count(*) from public.%I where workspace_id = $1', t) into n using chenab;
    if n > 0 then leaks := leaks || format('Bilal sees %s in %s. ', n, t); end if;
  end loop;
  select count(*) into n from public.workspaces where id = chenab;
  if n > 0 then leaks := leaks || 'Bilal sees the workspace. '; end if;
  select count(*) into n from storage.objects where bucket_id = 'cv-files' and name like chenab || '/%';
  if n > 0 then leaks := leaks || format('Bilal sees %s CV files. ', n); end if;

  -- Ayesha looks for Ravi Textiles' rows.
  perform pg_temp.act_as(pg_temp.id('ayesha'));
  foreach t in array tables loop
    execute format('select count(*) from public.%I where workspace_id = $1', t) into n using ravi;
    if n > 0 then leaks := leaks || format('Ayesha sees %s in %s. ', n, t); end if;
  end loop;
  select count(*) into n from public.workspaces where id = ravi;
  if n > 0 then leaks := leaks || 'Ayesha sees the workspace. '; end if;
  select count(*) into n from storage.objects where bucket_id = 'cv-files' and name like ravi || '/%';
  if n > 0 then leaks := leaks || format('Ayesha sees %s CV files. ', n); end if;

  -- And Ayesha still sees her own rows everywhere.
  foreach t in array tables loop
    execute format('select count(*) from public.%I where workspace_id = $1', t) into n using chenab;
    if n = 0 then own_missing := own_missing || t || ' '; end if;
  end loop;
  perform pg_temp.act_as_test();
  perform pg_temp.record(
    'Neither company sees any of the other''s rows, in all 18 tables and in CV storage',
    leaks = '',
    coalesce(nullif(leaks, ''), 'Nothing seen either way.')
  );
  perform pg_temp.record(
    'Ayesha still sees all of her own company''s rows',
    own_missing = '',
    coalesce(nullif('Missing: ' || own_missing, 'Missing: '), 'All 18 tables.')
  );
end $$;

-- Bilal can't change, delete or add to Chenab Logistics' data.
do $$
declare
  n_changed int;
  n_deleted int := 0;
  err_delete text;
  err_add text;
  err_link text;
  err_inbox text;
  err_key text;
  err_upload text;
  err_file_delete text;
  n_file_deleted int := 0;
  chenab uuid := pg_temp.id('chenab');
  ravi uuid := pg_temp.id('ravi');
begin
  perform pg_temp.act_as(pg_temp.id('bilal'));

  update public.jobs set title = 'Changed by Bilal' where id = pg_temp.id('chenab_job');
  get diagnostics n_changed = row_count;

  begin
    delete from public.candidates where workspace_id = chenab;
    get diagnostics n_deleted = row_count;
  exception when others then err_delete := sqlstate || ' ' || sqlerrm;
  end;

  begin
    insert into public.jobs (workspace_id, code, title, city, description, min_years, max_years)
    values (chenab, 'FAKE-01', 'Planted job', 'Lahore', 'x', 0, 1);
  exception when others then err_add := sqlstate || ' ' || sqlerrm;
  end;

  begin
    insert into public.job_requirements (workspace_id, job_id, label, kind)
    values (ravi, pg_temp.id('chenab_job'), 'Planted', 'must');
  exception when others then err_link := sqlstate || ' ' || sqlerrm;
  end;

  begin
    perform public.connect_inbox(chenab, 'bilal@ravi-textiles.example', 'imap.gmail.com', 993, 'x');
  exception when others then err_inbox := sqlstate || ' ' || sqlerrm;
  end;

  begin
    perform public.save_ai_key(chenab, 'openai', 'sk-proj-bilalinventedkey0000000000');
  exception when others then err_key := sqlstate || ' ' || sqlerrm;
  end;

  begin
    insert into storage.objects (bucket_id, name) values ('cv-files', chenab || '/planted/cv.pdf');
  exception when others then err_upload := sqlstate || ' ' || sqlerrm;
  end;

  begin
    -- Supabase refuses deletes typed straight into SQL. The Storage service
    -- turns that guard off for its own deletes, so do the same here: then
    -- only the workspace rules can stop Bilal.
    perform set_config('storage.allow_delete_query', 'true', true);
    delete from storage.objects where bucket_id = 'cv-files' and name like chenab || '/%';
    get diagnostics n_file_deleted = row_count;
  exception when others then err_file_delete := sqlstate || ' ' || sqlerrm;
  end;
  perform set_config('storage.allow_delete_query', 'false', true);

  perform pg_temp.act_as_test();
  perform pg_temp.record('Bilal can''t change Chenab Logistics'' jobs', n_changed = 0, format('%s changed.', n_changed));
  perform pg_temp.record('Bilal can''t delete Chenab Logistics'' candidates', n_deleted = 0 and err_delete like '42501%', coalesce(err_delete, format('%s deleted.', n_deleted)));
  perform pg_temp.record('Bilal can''t add a job to Chenab Logistics', err_add like '42501%', coalesce(err_add, 'It was added.'));
  perform pg_temp.record('Bilal can''t link his rows to a Chenab Logistics job, even knowing its id',
    err_link like '23503%', coalesce(err_link, 'It was linked.'));
  perform pg_temp.record('Bilal can''t connect Chenab Logistics'' inbox', err_inbox like '42501%', coalesce(err_inbox, 'It worked.'));
  perform pg_temp.record('Bilal can''t change Chenab Logistics'' AI key', err_key like '42501%', coalesce(err_key, 'It worked.'));
  perform pg_temp.record('Bilal can''t upload a file into Chenab Logistics'' folder', err_upload like '42501%',
    coalesce(err_upload, 'It was uploaded.'));
  perform pg_temp.record('Bilal can''t delete Chenab Logistics'' CV files', err_file_delete is null and n_file_deleted = 0,
    coalesce(err_file_delete, format('%s deleted.', n_file_deleted)));
end $$;

-- Bilal can't use save_job on Chenab Logistics' job, even knowing its id and
-- the workspace's id. Each try must fail and change nothing, in either company.
do $$
declare
  chenab uuid := pg_temp.id('chenab');
  ravi uuid := pg_temp.id('ravi');
  chenab_job uuid := pg_temp.id('chenab_job');
  wanted jsonb := '[{"label": "Planted", "kind": "must"}]';
  before_all text;
  after_all text;
  err_own_new text;
  err_own_edit text;
  err_theirs_edit text;
  err_theirs_new text;
  err_theirs_add text;
  n_chenab bigint;
  n_ravi bigint;
begin
  select string_agg(row_to_json(j)::text, '|' order by j.id)
      || (select string_agg(row_to_json(q)::text, '|' order by q.id) from public.job_requirements q)
    into before_all from public.jobs j;

  perform pg_temp.act_as(pg_temp.id('bilal'));
  begin
    perform public.save_job(ravi, chenab_job, true, 'X-01', 'Changed by Bilal', 'Lahore', 'x', 0, 1, wanted);
  exception when others then err_own_new := sqlstate || ' ' || sqlerrm;
  end;
  begin
    perform public.save_job(ravi, chenab_job, false, 'X-01', 'Changed by Bilal', 'Lahore', 'x', 0, 1, wanted);
  exception when others then err_own_edit := sqlstate || ' ' || sqlerrm;
  end;
  begin
    perform public.save_job(chenab, chenab_job, false, 'X-01', 'Changed by Bilal', 'Lahore', 'x', 0, 1, wanted);
  exception when others then err_theirs_edit := sqlstate || ' ' || sqlerrm;
  end;
  begin
    perform public.save_job(chenab, chenab_job, true, 'X-01', 'Changed by Bilal', 'Lahore', 'x', 0, 1, wanted);
  exception when others then err_theirs_new := sqlstate || ' ' || sqlerrm;
  end;
  begin
    perform public.save_job(chenab, gen_random_uuid(), true, 'X-01', 'Planted by Bilal', 'Lahore', 'x', 0, 1, wanted);
  exception when others then err_theirs_add := sqlstate || ' ' || sqlerrm;
  end;
  select count(*) filter (where c.job_id = chenab_job), count(*) filter (where c.job_id = pg_temp.id('ravi_job'))
    into n_chenab, n_ravi from public.job_counts() c;
  perform pg_temp.act_as_test();

  select string_agg(row_to_json(j)::text, '|' order by j.id)
      || (select string_agg(row_to_json(q)::text, '|' order by q.id) from public.job_requirements q)
    into after_all from public.jobs j;

  perform pg_temp.record('Bilal can''t add a job with the id of a Chenab Logistics job', err_own_new like 'P0002%',
    coalesce(err_own_new, 'It was saved.'));
  perform pg_temp.record('Bilal can''t save over a Chenab Logistics job from his own workspace', err_own_edit like 'P0002%',
    coalesce(err_own_edit, 'It was saved.'));
  perform pg_temp.record('Bilal can''t save over it by naming Chenab Logistics'' workspace either',
    err_theirs_edit like 'P0002%' and err_theirs_new like '42501%',
    format('%s / %s', coalesce(err_theirs_edit, 'saved'), coalesce(err_theirs_new, 'saved')));
  perform pg_temp.record('Bilal can''t add a new job to Chenab Logistics with save_job', err_theirs_add like '42501%',
    coalesce(err_theirs_add, 'It was saved.'));
  perform pg_temp.record('None of those tries changed a job or a requirement in either company',
    before_all is not null and before_all = after_all, 'Compared every job and requirement before and after.');
  perform pg_temp.record('Bilal''s job_counts shows only his own job', n_chenab = 0 and n_ravi = 1,
    format('Chenab Logistics %s, Ravi Textiles %s.', n_chenab, n_ravi));
end $$;

-- CV files and people go through the server. Even an admin of the same company
-- can't reach the stored files, add a record, say a file is clean or delete.
do $$
declare
  n_seen bigint;
  n_deleted int := 0;
  done text := '';
  chenab uuid := pg_temp.id('chenab');
  v_cand uuid := pg_temp.id('chenab_candidate');
begin
  perform pg_temp.act_as(pg_temp.id('ayesha'));
  select count(*) into n_seen from storage.objects where bucket_id = 'cv-files';
  begin
    perform set_config('storage.allow_delete_query', 'true', true);
    delete from storage.objects where bucket_id = 'cv-files';
    get diagnostics n_deleted = row_count;
  exception when insufficient_privilege then null; end;
  perform set_config('storage.allow_delete_query', 'false', true);
  begin
    insert into storage.objects (bucket_id, name) values ('cv-files', chenab || '/cvs/planted.pdf');
    done := done || 'uploaded a file; ';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.cv_files (workspace_id, candidate_id, storage_path, file_name, file_type, size_bytes, source)
    values (chenab, v_cand, chenab || '/cvs/planted.pdf', 'cv.pdf', 'pdf', 1000, 'upload');
    done := done || 'added a file record; ';
  exception when insufficient_privilege then null; end;
  begin
    update public.cv_files set scan_status = 'clean', virus_scanned_at = now() where workspace_id = chenab;
    done := done || 'marked a file clean; ';
  exception when insufficient_privilege then null; end;
  begin
    update public.cv_files set scan_status = 'clean' where workspace_id = chenab;
    done := done || 'marked a file clean without a scan; ';
  exception when insufficient_privilege then null; end;
  begin
    perform storage_path from public.cv_files where workspace_id = chenab;
    done := done || 'read where a file is stored; ';
  exception when insufficient_privilege then null; end;
  begin
    perform extracted_text from public.cv_files where workspace_id = chenab;
    done := done || 'read the stored text; ';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.cv_files where workspace_id = chenab;
    done := done || 'deleted a file record; ';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.candidates (workspace_id, full_name) values (chenab, 'Planted Person');
    done := done || 'added a person; ';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.candidates where id = v_cand;
    done := done || 'deleted a person; ';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.workspaces where id = chenab;
    done := done || 'deleted the workspace; ';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.import_jobs (workspace_id, source, total) values (chenab, 'inbox', 1);
    done := done || 'started an import; ';
  exception when insufficient_privilege then null; end;
  begin
    update public.import_items set outcome = 'imported' where workspace_id = chenab;
    done := done || 'changed the import list; ';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.possible_duplicates where workspace_id = chenab;
    done := done || 'removed a possible duplicate; ';
  exception when insufficient_privilege then null; end;
  perform pg_temp.act_as_test();
  perform pg_temp.record('Nobody can see, add or delete stored CV files directly, not even their own', n_seen = 0 and n_deleted = 0,
    format('%s seen, %s deleted.', n_seen, n_deleted));
  perform pg_temp.record('An admin can''t add files or people, mark a file clean, or delete, except through the app', done = '',
    coalesce(nullif(done, ''), 'All 12 tries refused.'));
end $$;

-- Even the server can't call a file clean without a scan.
do $$
declare
  err text;
begin
  perform pg_temp.act_as_server();
  begin
    update public.cv_files set scan_status = 'clean' where workspace_id = pg_temp.id('chenab');
  exception when others then err := sqlstate || ' ' || sqlerrm;
  end;
  perform pg_temp.act_as_test();
  perform pg_temp.record('Not even the server can mark a file clean without a scan time', err like '23514%', coalesce(err, 'It could.'));
end $$;

-- Secrets: no signed-in person can read them, not even an admin of the same company.
do $$
declare
  err_table text;
  err_vault text;
  err_password text;
  err_key text;
  v_start text;
  v_last4 text;
  v_inbox text;
  chenab uuid := pg_temp.id('chenab');
  readable text;
  n_plain bigint;
begin
  perform pg_temp.act_as(pg_temp.id('ayesha'));
  begin
    perform count(*) from private.secrets;
  exception when others then err_table := sqlstate || ' ' || sqlerrm;
  end;
  begin
    perform count(*) from vault.decrypted_secrets;
  exception when others then err_vault := sqlstate || ' ' || sqlerrm;
  end;
  begin
    perform public.read_inbox_password(chenab);
  exception when others then err_password := sqlstate || ' ' || sqlerrm;
  end;
  begin
    perform public.read_ai_key(chenab);
  exception when others then err_key := sqlstate || ' ' || sqlerrm;
  end;
  select key_start, key_last4 into v_start, v_last4 from public.ai_keys where workspace_id = chenab;
  select email into v_inbox from public.email_connections where workspace_id = chenab;
  -- Everything Ayesha can read about the inbox and the key, as text.
  select coalesce((select row_to_json(c)::text from public.email_connections c where c.workspace_id = chenab), '')
      || coalesce((select row_to_json(k)::text from public.ai_keys k where k.workspace_id = chenab), '')
    into readable;
  perform pg_temp.act_as_test();

  -- Vault keeps the values encrypted.
  select count(*) into n_plain from vault.secrets
  where secret like '%chenab-app-password-1%' or secret like '%chenabinventedkey%';

  perform pg_temp.record('Ayesha can''t read the table that links to the secrets', err_table like '42501%',
    coalesce(err_table, 'She could.'));
  perform pg_temp.record('Ayesha can''t read Vault', err_vault like '42501%', coalesce(err_vault, 'She could.'));
  perform pg_temp.record('Ayesha can''t read the inbox password back', err_password like '42501%',
    coalesce(err_password, 'She could.'));
  perform pg_temp.record('Ayesha can''t read the AI key back', err_key like '42501%', coalesce(err_key, 'She could.'));
  perform pg_temp.record(
    'Ayesha sees the inbox address and the key''s start and last 4 characters, and nothing more',
    v_inbox = 'careers@chenab-logistics.example' and v_start = 'sk-ant-' and v_last4 = 'x7Qa'
      and readable not like '%chenab-app-password-1%' and readable not like '%chenabinventedkey%',
    format('%s, key shown as %s••••%s', v_inbox, v_start, v_last4)
  );
  perform pg_temp.record('Vault stores the password and key encrypted, not as typed', n_plain = 0,
    format('%s stored as typed.', n_plain));
end $$;

-- Only the server's secret key can read the secrets back.
do $$
declare
  v_password text;
  v_key text;
  v_other text;
begin
  perform pg_temp.act_as_server();
  v_password := public.read_inbox_password(pg_temp.id('chenab'));
  v_key := public.read_ai_key(pg_temp.id('chenab'));
  v_other := public.read_inbox_password(pg_temp.id('ravi'));
  perform pg_temp.act_as_test();
  perform pg_temp.record(
    'The server''s secret key can read them back (needed to read the inbox in step 5)',
    v_password = 'chenab-app-password-1' and v_key = 'sk-ant-api03-chenabinventedkey000000000x7Qa'
      and v_other = 'ravi-app-password-2',
    case when v_password is null then 'Nothing came back.' else 'Each company''s own password and key came back.' end
  );
end $$;

-- Signed-out visitors get nothing.
do $$
declare
  err_read text;
  err_create text;
  err_storage text;
  err_save text;
  err_counts text;
  n_files bigint;
begin
  perform pg_temp.act_as_visitor();
  begin
    perform count(*) from public.workspaces;
  exception when others then err_read := sqlstate || ' ' || sqlerrm;
  end;
  begin
    perform public.create_workspace('Planted Ltd', 'Other', '1–10', 'Other', 'Nobody');
  exception when others then err_create := sqlstate || ' ' || sqlerrm;
  end;
  begin
    select count(*) into n_files from storage.objects where bucket_id = 'cv-files';
  exception when others then err_storage := sqlstate || ' ' || sqlerrm;
  end;
  begin
    perform public.save_job(pg_temp.id('chenab'), gen_random_uuid(), true, 'X-01', 'Planted', 'Lahore', 'x', 0, 1,
      '[{"label": "Planted", "kind": "must"}]');
  exception when others then err_save := sqlstate || ' ' || sqlerrm;
  end;
  begin
    perform count(*) from public.job_counts();
  exception when others then err_counts := sqlstate || ' ' || sqlerrm;
  end;
  perform pg_temp.act_as_test();
  perform pg_temp.record('Signed-out visitors can''t read any table', err_read like '42501%', coalesce(err_read, 'They could.'));
  perform pg_temp.record('Signed-out visitors can''t create a workspace', err_create like '42501%',
    coalesce(err_create, 'They could.'));
  perform pg_temp.record('Signed-out visitors can''t see any CV file', err_storage is not null or n_files = 0,
    coalesce(err_storage, format('%s files seen.', n_files)));
  perform pg_temp.record('Signed-out visitors can''t call save_job or job_counts',
    err_save like '42501 permission denied for function%' and err_counts like '42501 permission denied for function%',
    format('%s / %s', coalesce(err_save, 'They could.'), coalesce(err_counts, 'They could.')));
end $$;

-- Hina, a recruiter, can work with candidates but not change admin settings.
do $$
declare
  n_jobs bigint;
  n_trash int;
  n_workspace int;
  n_log bigint;
  n_key int;
  err_inbox text;
  chenab uuid := pg_temp.id('chenab');
begin
  perform pg_temp.act_as(pg_temp.id('hina'));
  select count(*) into n_jobs from public.jobs where workspace_id = chenab;
  update public.email_connections set mailbox_delete = true where workspace_id = chenab;
  get diagnostics n_trash = row_count;
  begin
    delete from public.workspaces where id = chenab;
    get diagnostics n_workspace = row_count;
  exception when insufficient_privilege then n_workspace := 0; end;
  perform pg_temp.act_as_server();
  if public.delete_workspace(chenab, pg_temp.id('hina')) then n_workspace := 1; end if;
  perform pg_temp.act_as(pg_temp.id('hina'));
  select count(*) into n_log from public.activity_log where workspace_id = chenab;
  delete from public.ai_keys where workspace_id = chenab;
  get diagnostics n_key = row_count;
  begin
    perform public.connect_inbox(chenab, 'hina@chenab-logistics.example', 'imap.gmail.com', 993, 'x');
  exception when others then err_inbox := sqlstate || ' ' || sqlerrm;
  end;
  perform pg_temp.act_as_test();
  perform pg_temp.record('Hina (recruiter) sees her company''s jobs', n_jobs = 1, format('%s jobs.', n_jobs));
  perform pg_temp.record(
    'Hina can''t turn on Trash, remove the AI key, delete the workspace or read the activity log',
    n_trash = 0 and n_key = 0 and n_workspace = 0 and n_log = 0,
    format('Trash %s, key %s, workspace %s, log rows %s.', n_trash, n_key, n_workspace, n_log)
  );
  perform pg_temp.record('Hina can''t connect the inbox', err_inbox like '42501%', coalesce(err_inbox, 'She could.'));
end $$;

-- Ayesha, the admin, can turn on Trash.
do $$
declare
  n int;
begin
  perform pg_temp.act_as(pg_temp.id('ayesha'));
  update public.email_connections set mailbox_delete = true where workspace_id = pg_temp.id('chenab');
  get diagnostics n = row_count;
  perform pg_temp.act_as_test();
  perform pg_temp.record('Ayesha (admin) can turn on Trash', n = 1, format('%s changed.', n));
end $$;

-- Templates: the three built-in ones can be edited, not deleted.
do $$
declare
  n_built_in bigint;
  n_deleted int;
  n_own_deleted int;
  err_built_in text;
  v_template uuid;
  chenab uuid := pg_temp.id('chenab');
begin
  perform pg_temp.act_as(pg_temp.id('ayesha'));
  select count(*) into n_built_in from public.email_templates where workspace_id = chenab and built_in;
  delete from public.email_templates where workspace_id = chenab and built_in;
  get diagnostics n_deleted = row_count;
  begin
    insert into public.email_templates (workspace_id, name, kind, subject, body, built_in)
    values (chenab, 'Sneaky', 'other', 'Hi', 'Hi', true);
  exception when others then err_built_in := sqlstate || ' ' || sqlerrm;
  end;
  insert into public.email_templates (workspace_id, name, kind, subject, body)
  values (chenab, 'Documents before joining', 'other', 'Documents', 'Please send your documents.')
  returning id into v_template;
  delete from public.email_templates where id = v_template;
  get diagnostics n_own_deleted = row_count;
  perform pg_temp.act_as_test();
  perform pg_temp.record('A new workspace gets the 3 built-in templates', n_built_in = 3, format('%s built-in.', n_built_in));
  perform pg_temp.record('Built-in templates can''t be deleted', n_deleted = 0, format('%s deleted.', n_deleted));
  perform pg_temp.record('Nobody can make their own template built-in', err_built_in like '42501%',
    coalesce(err_built_in, 'It worked.'));
  perform pg_temp.record('Your own templates can be deleted', n_own_deleted = 1, format('%s deleted.', n_own_deleted));
end $$;

-- Sent emails: a queued email can be taken back; a sent one can't be changed or deleted.
do $$
declare
  n_undo int;
  n_deleted int;
  err_change text;
  err_actor text;
  v_email uuid;
  chenab uuid := pg_temp.id('chenab');
begin
  perform pg_temp.act_as(pg_temp.id('ayesha'));
  insert into public.sent_emails (workspace_id, candidate_id, source, to_name, to_email, subject, body)
  values (chenab, pg_temp.id('chenab_candidate'), 'own', 'Hira Baig', 'hira.baig@example.com', 'Hello', 'Hello')
  returning id into v_email;
  delete from public.sent_emails where id = v_email;
  get diagnostics n_undo = row_count;

  perform pg_temp.act_as_server();
  update public.sent_emails set status = 'sent', sent_at = now() where workspace_id = chenab;

  perform pg_temp.act_as(pg_temp.id('ayesha'));
  delete from public.sent_emails where workspace_id = chenab;
  get diagnostics n_deleted = row_count;
  begin
    update public.sent_emails set subject = 'Changed afterwards' where workspace_id = chenab;
  exception when others then err_change := sqlstate || ' ' || sqlerrm;
  end;
  begin
    insert into public.activity_log (workspace_id, actor_id, action)
    values (chenab, pg_temp.id('bilal'), 'candidate.deleted');
  exception when others then err_actor := sqlstate || ' ' || sqlerrm;
  end;
  perform pg_temp.act_as_test();
  perform pg_temp.record('A queued email can be taken back (Undo)', n_undo = 1, format('%s taken back.', n_undo));
  perform pg_temp.record('A sent email can''t be deleted', n_deleted = 0, format('%s deleted.', n_deleted));
  perform pg_temp.record('A sent email can''t be changed', err_change like '42501%', coalesce(err_change, 'It was changed.'));
  perform pg_temp.record('Nobody can write to the activity log as someone else', err_actor like '42501%',
    coalesce(err_actor, 'It worked.'));
end $$;

-- Rows can't be moved between workspaces, even by someone in both.
do $$
declare
  err_move text;
  err_path text;
  chenab uuid := pg_temp.id('chenab');
  ravi uuid := pg_temp.id('ravi');
begin
  insert into public.members (workspace_id, user_id, role, full_name)
  values (ravi, pg_temp.id('ayesha'), 'recruiter', 'Ayesha Siddiqui');

  perform pg_temp.act_as(pg_temp.id('ayesha'));
  begin
    update public.jobs set workspace_id = ravi where id = pg_temp.id('chenab_job');
  exception when others then err_move := sqlstate || ' ' || sqlerrm;
  end;
  begin
    perform pg_temp.act_as_server();
    insert into public.cv_files (workspace_id, candidate_id, storage_path, file_name, file_type, size_bytes, source)
    values (chenab, pg_temp.id('chenab_candidate'), ravi || '/x/cv.pdf', 'cv.pdf', 'pdf', 1000, 'upload');
  exception when others then err_path := sqlstate || ' ' || sqlerrm;
  end;
  perform pg_temp.act_as_test();
  delete from public.members where workspace_id = ravi and user_id = pg_temp.id('ayesha');

  perform pg_temp.record('A job can''t be moved to another workspace, even by someone in both', err_move like '42501%',
    coalesce(err_move, 'It moved.'));
  perform pg_temp.record('A CV file record can''t point into another company''s storage folder', err_path like '23514%',
    coalesce(err_path, 'It could.'));
end $$;

-- Deleting a candidate deletes their details, and their email leaves the Inbox.
do $$
declare
  m public.inbox_messages;
  n_left bigint;
  v_other jsonb;
  v_first jsonb;
  v_done jsonb;
  chenab uuid := pg_temp.id('chenab');
  v_cand uuid := pg_temp.id('chenab_candidate');
begin
  perform pg_temp.act_as_server();
  -- Ravi Textiles' workspace can't be used to delete Chenab Logistics' person.
  v_other := public.delete_people(pg_temp.id('ravi'), pg_temp.id('bilal'), array[v_cand], '{}');
  v_first := public.delete_people(chenab, pg_temp.id('ayesha'), array[v_cand], '{}');
  v_done := public.delete_people(chenab, pg_temp.id('ayesha'), array[v_cand],
    array(select public.files_of_people(chenab, array[v_cand])));
  perform pg_temp.act_as_test();
  select * into m from public.inbox_messages where id = pg_temp.id('chenab_email');
  select (select count(*) from public.applications where candidate_id = v_cand)
       + (select count(*) from public.cv_files where candidate_id = v_cand)
       + (select count(*) from public.sent_emails where candidate_id = v_cand)
       + (select count(*) from public.possible_duplicates where v_cand in (candidate_id, other_id))
       + (select count(*) from public.requirement_results where application_id = pg_temp.id('chenab_application'))
    into n_left;
  perform pg_temp.record('One company''s server request can''t delete the other''s person', v_other ->> 'count' = '0', v_other::text);
  perform pg_temp.record('Nothing is deleted while a stored file is still there', v_first ->> 'answer' = 'look-again', v_first::text);
  perform pg_temp.record('Deleting a candidate deletes their scores, CV records and emails', n_left = 0 and v_done ->> 'count' = '1',
    format('%s rows left.', n_left));
  perform pg_temp.record('Their email leaves the Inbox, and only its fingerprint stays',
    m.removed_at is not null and m.from_name is null and m.from_email = '' and m.subject = '' and m.attachments = '[]'
      and m.job_id is null and m.candidate_id is null and m.fingerprint = repeat('a', 64), 'Sender, subject and file names cleared.');
end $$;

-- Disconnecting the inbox and removing the AI key delete the secrets.
do $$
declare
  v_password_id uuid;
  v_key_id uuid;
  n_vault bigint;
  chenab uuid := pg_temp.id('chenab');
begin
  select vault_secret_id into v_password_id from private.secrets where workspace_id = chenab and kind = 'inbox_password';
  select vault_secret_id into v_key_id from private.secrets where workspace_id = chenab and kind = 'ai_key';
  perform pg_temp.act_as(pg_temp.id('ayesha'));
  delete from public.email_connections where workspace_id = chenab;
  delete from public.ai_keys where workspace_id = chenab;
  perform pg_temp.act_as_test();
  select count(*) into n_vault from vault.secrets where id in (v_password_id, v_key_id);
  perform pg_temp.record('Disconnecting the inbox and removing the AI key delete them from Vault',
    v_password_id is not null and v_key_id is not null and n_vault = 0,
    format('%s left in Vault.', n_vault));
end $$;

-- Deleting a workspace deletes everything in it, secrets included.
do $$
declare
  t text;
  n bigint;
  left_over text := '';
  v_secrets uuid[];
  ravi uuid := pg_temp.id('ravi');
  tables text[] := array['members', 'jobs', 'job_requirements', 'candidates', 'applications',
    'requirement_results', 'email_connections', 'inbox_messages', 'cv_files', 'import_jobs', 'import_items', 'possible_duplicates', 'cv_readings', 'ai_keys',
    'email_templates', 'sent_emails', 'activity_log'];
begin
  select array_agg(vault_secret_id) into v_secrets from private.secrets where workspace_id = ravi;
  perform pg_temp.act_as_server();
  if not public.delete_workspace(ravi, pg_temp.id('bilal')) then left_over := 'Not deleted. '; end if;
  perform pg_temp.act_as_test();
  foreach t in array tables loop
    execute format('select count(*) from public.%I where workspace_id = $1', t) into n using ravi;
    if n > 0 then left_over := left_over || format('%s in %s. ', n, t); end if;
  end loop;
  select count(*) into n from private.secrets where workspace_id = ravi;
  if n > 0 then left_over := left_over || 'secret links. '; end if;
  select count(*) into n from vault.secrets where id = any (v_secrets);
  if n > 0 then left_over := left_over || format('%s in Vault. ', n); end if;
  perform pg_temp.record('Deleting a workspace deletes all its rows and its secrets',
    left_over = '' and cardinality(v_secrets) = 2,
    coalesce(nullif(left_over, ''), 'Nothing left.'));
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
  select string_agg(format('%s  %s. %s', case when passed then 'PASS' else 'FAIL' end, check_name, detail), E'\n' order by n)
    into v_lines
  from pg_temp.test_results;
  raise exception E'TEST RESULTS: % of % passed\n%', v_total - v_failed, v_total, v_lines;
end $$;

rollback;

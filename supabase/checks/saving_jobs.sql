-- HireSorted: check that a job and its requirements are saved together.
--
-- Run it in the Supabase SQL editor (or with the MCP execute_sql tool) after
-- the migrations. Like two_companies.sql, the last step always stops with an
-- error that lists the results, which cancels every change the test made.
-- Nothing is left in the database.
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

create function pg_temp.act_as_test()
returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end;
$$;

-- A list of requirements, such as reqs('React|Node', 'Figma').
create function pg_temp.reqs(p_must text, p_nice text default null)
returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('label', x.label, 'kind', x.kind) order by x.kind, x.n), '[]')
  from (
    select label, 'must' as kind, n from string_to_table(p_must, '|') with ordinality as t (label, n)
    union all
    select label, 'nice', n from string_to_table(p_nice, '|') with ordinality as t (label, n)
  ) x;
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
  other uuid := 'e0000000-0000-4000-8000-000000000002';
  react uuid;
  node uuid;
  figma uuid;
  figma_2 uuid;
  cand uuid;
  app uuid;
  v_list text;
  v_text text;
  v_before text;
  v_count bigint;
  v_results bigint;
  v_err text;
  v_err_2 text;
  v_total bigint;
  v_new bigint;
  v_short bigint;
begin
  perform pg_temp.act_as(ayesha);
  ws := public.create_workspace('Chenab Logistics', 'Logistics and transport', '51–200', 'Pakistan', 'Ayesha Siddiqui');

  -- Add
  perform public.save_job(ws, job, true, 'MERN-01', ' MERN Stack Developer ', 'Lahore', 'Build our web apps.', 2, 4,
    pg_temp.reqs('React|Node.js', 'Figma'));
  select string_agg(label || ':' || kind, ', ' order by position) into v_list from public.job_requirements where job_id = job;
  select title || '/' || status into v_text from public.jobs where id = job;
  perform pg_temp.record('A new job is saved with its requirements, in order',
    v_text = 'MERN Stack Developer/open' and v_list = 'React:must, Node.js:must, Figma:nice', v_text || ' ' || v_list);
  select id into react from public.job_requirements where job_id = job and label = 'React';
  select id into node from public.job_requirements where job_id = job and label = 'Node.js';
  select id into figma from public.job_requirements where job_id = job and label = 'Figma';

  -- The same call again, as a double click sends it
  perform public.save_job(ws, job, true, 'MERN-01', 'MERN Stack Developer', 'Lahore', 'Build our web apps.', 2, 4,
    pg_temp.reqs('React|Node.js', 'Figma'));
  select count(*) into v_count from public.jobs where workspace_id = ws;
  select count(*) into v_total from public.job_requirements where job_id = job and id in (react, node, figma);
  select count(*) into v_new from public.job_requirements where workspace_id = ws;
  perform pg_temp.record('Sending the same new job twice makes one job and no extra requirements',
    v_count = 1 and v_total = 3 and v_new = 3, format('%s job, %s requirements.', v_count, v_new));

  -- A candidate whose results point at the requirements
  -- People come from the server only.
  execute 'set local role service_role';
  insert into public.candidates (workspace_id, full_name) values (ws, 'Hira Baig') returning id into cand;
  perform pg_temp.act_as(ayesha);
  insert into public.applications (workspace_id, job_id, candidate_id) values (ws, job, cand) returning id into app;
  -- So do the results.
  execute 'set local role service_role';
  insert into public.requirement_results (workspace_id, application_id, requirement_id, result)
  values (ws, app, react, 'met'), (ws, app, node, 'partly'), (ws, app, figma, 'missing');
  perform pg_temp.act_as(ayesha);

  -- Edit: Node.js goes, Figma becomes a must-have, TypeScript is new, the title changes
  perform public.save_job(ws, job, false, 'MERN-01', 'Senior MERN Developer', 'Karachi', 'New words.', 3, 6,
    jsonb_build_array(
      jsonb_build_object('id', figma, 'label', 'Figma', 'kind', 'must'),
      jsonb_build_object('id', react, 'label', 'React', 'kind', 'must'),
      jsonb_build_object('label', 'TypeScript', 'kind', 'nice')));
  select string_agg(label || ':' || kind || case when id in (react, figma) then ' (kept)' else '' end, ', ' order by position)
    into v_list from public.job_requirements where job_id = job;
  select count(*) into v_results from public.requirement_results where application_id = app;
  perform pg_temp.record('Editing keeps the ids of requirements that stay, even when moved between the lists',
    v_list = 'Figma:must (kept), React:must (kept), TypeScript:nice', v_list);
  perform pg_temp.record('Results for kept requirements stay, and go with a removed one', v_results = 2, format('%s results.', v_results));

  -- Taken out and typed again before saving, with no id
  perform public.save_job(ws, job, false, 'MERN-01', 'Senior MERN Developer', 'Karachi', 'New words.', 3, 6,
    pg_temp.reqs('react|Figma', 'TypeScript'));
  select count(*) into v_count from public.job_requirements where job_id = job and id in (react, figma);
  perform pg_temp.record('A requirement typed again with the same words keeps its id', v_count = 2, format('%s kept.', v_count));

  -- The same id with different words is a new requirement
  perform public.save_job(ws, job, false, 'MERN-01', 'Senior MERN Developer', 'Karachi', 'New words.', 3, 6,
    jsonb_build_array(
      jsonb_build_object('id', react, 'label', 'React', 'kind', 'must'),
      jsonb_build_object('id', figma, 'label', 'Bookkeeping', 'kind', 'must')));
  select id into figma_2 from public.job_requirements where job_id = job and label = 'Bookkeeping';
  select count(*) into v_results from public.requirement_results where application_id = app;
  perform pg_temp.record('Different words get a new id, so old results never prove something else',
    figma_2 is not null and figma_2 <> figma and v_results = 1, format('%s results left.', v_results));

  -- The same words in both lists, one of them with its id
  perform public.save_job(ws, job, false, 'MERN-01', 'Senior MERN Developer', 'Karachi', 'New words.', 3, 6,
    jsonb_build_array(
      jsonb_build_object('label', 'React', 'kind', 'must'),
      jsonb_build_object('id', react, 'label', 'React', 'kind', 'nice')));
  select kind into v_text from public.job_requirements where id = react;
  select count(*) into v_count from public.job_requirements where job_id = job;
  perform pg_temp.record('An id sent with one item isn''t taken by another with the same words',
    v_text = 'nice' and v_count = 2, format('%s, %s requirements.', v_text, v_count));

  -- Saves that fail halfway leave everything as it was
  select row_to_json(j)::text || (select string_agg(row_to_json(q)::text, '|' order by q.id) from public.job_requirements q where q.job_id = j.id)
    into v_before from public.jobs j where j.id = job;
  begin
    perform public.save_job(ws, job, false, 'MERN-02', 'Half saved', 'Multan', 'Half.', 1, 2,
      jsonb_build_array(jsonb_build_object('label', 'Fine', 'kind', 'must'), jsonb_build_object('label', repeat('x', 201), 'kind', 'must')));
  exception when others then v_err := sqlstate;
  end;
  select row_to_json(j)::text || (select string_agg(row_to_json(q)::text, '|' order by q.id) from public.job_requirements q where q.job_id = j.id)
    into v_text from public.jobs j where j.id = job;
  perform pg_temp.record('An edit whose last requirement is refused changes nothing at all',
    v_err = '23514' and v_text = v_before, coalesce(v_err, 'It was saved.'));

  v_err := null;
  begin
    perform public.save_job(ws, other, true, 'HALF-01', 'Half a job', 'Multan', 'Half.', 1, 2,
      jsonb_build_array(jsonb_build_object('label', 'Fine', 'kind', 'must'), jsonb_build_object('label', '  ', 'kind', 'nice')));
  exception when others then v_err := sqlstate;
  end;
  select count(*) into v_count from public.jobs where id = other;
  select count(*) into v_total from public.job_requirements where job_id = other;
  perform pg_temp.record('A new job whose last requirement is refused isn''t added at all',
    v_err = '23514' and v_count = 0 and v_total = 0, coalesce(v_err, 'It was saved.'));

  -- Codes
  v_err := null;
  begin
    perform public.save_job(ws, other, true, 'MERN-01', 'Another job', 'Multan', 'Text.', 1, 2, pg_temp.reqs('Excel'));
  exception when others then v_err := sqlstate || ' ' || sqlerrm;
  end;
  select count(*) into v_count from public.jobs where id = other;
  perform pg_temp.record('Two jobs can''t share a code', v_err like '23505%jobs_workspace_id_code_key%' and v_count = 0, coalesce(v_err, 'It was saved.'));

  -- Limits
  v_err := null;
  begin
    perform public.save_job(ws, other, true, 'BIG-01', 'Too many', 'Multan', 'Text.', 1, 2,
      (select jsonb_agg(jsonb_build_object('label', 'Skill ' || n, 'kind', 'must')) from generate_series(1, 21) n));
  exception when others then v_err := sqlstate || ' ' || sqlerrm;
  end;
  begin
    perform public.save_job(ws, other, true, 'BIG-01', 'Too many', 'Multan', 'Text.', 1, 2,
      pg_temp.reqs('Excel') || (select jsonb_agg(jsonb_build_object('label', 'Skill ' || n, 'kind', 'nice')) from generate_series(1, 21) n));
  exception when others then v_err_2 := sqlstate || ' ' || sqlerrm;
  end;
  perform pg_temp.record('21 must-haves or 21 nice-to-haves are refused', v_err like '22023%at most 20%' and v_err_2 like '22023%at most 20%',
    format('%s / %s', coalesce(v_err, 'saved'), coalesce(v_err_2, 'saved')));
  perform public.save_job(ws, other, true, 'BIG-01', 'Just enough', 'Multan', 'Text.', 0, 50,
    (select jsonb_agg(jsonb_build_object('label', 'Skill ' || n, 'kind', case when n <= 20 then 'must' else 'nice' end)) from generate_series(1, 40) n));
  select count(*) into v_count from public.job_requirements where job_id = other;
  perform pg_temp.record('20 of each, and 0 to 50 years, are accepted', v_count = 40, format('%s requirements.', v_count));

  v_err := null;
  begin
    perform public.save_job(ws, gen_random_uuid(), true, 'YRS-01', 'Too long', 'Multan', 'Text.', 1, 51, pg_temp.reqs('Excel'));
  exception when others then v_err := sqlstate;
  end;
  v_err_2 := null;
  begin
    perform public.save_job(ws, gen_random_uuid(), true, 'NONE-01', 'No must-haves', 'Multan', 'Text.', 1, 2, pg_temp.reqs(null, 'Excel'));
  exception when others then v_err_2 := sqlstate;
  end;
  perform pg_temp.record('51 years, or no must-haves, are refused', v_err = '23514' and v_err_2 = '22023',
    format('%s / %s', coalesce(v_err, 'saved'), coalesce(v_err_2, 'saved')));

  -- Counts
  select c.total, c.not_reviewed, c.shortlisted into v_total, v_new, v_short from public.job_counts() c where c.job_id = job;
  select count(*) into v_count from public.job_counts() c where c.job_id = other;
  perform pg_temp.record('job_counts counts the candidates of each job', v_total = 1 and v_new = 1 and v_short = 0 and v_count = 0,
    format('%s in all, %s not reviewed, %s shortlisted.', v_total, v_new, v_short));

  -- Editing a job that was deleted
  delete from public.jobs where id = job;
  v_err := null;
  begin
    perform public.save_job(ws, job, false, 'MERN-01', 'Back again', 'Lahore', 'Text.', 2, 4, pg_temp.reqs('React'));
  exception when others then v_err := sqlstate;
  end;
  select count(*) into v_count from public.jobs where id = job;
  select count(*) into v_total from public.candidates where id = cand;
  perform pg_temp.record('Editing a deleted job fails and doesn''t bring it back', v_err = 'P0002' and v_count = 0, coalesce(v_err, 'It was saved.'));
  perform pg_temp.record('Deleting a job keeps its candidates', v_total = 1, format('%s candidates.', v_total));
  perform pg_temp.act_as_test();

  -- Both functions run with the caller's own rights
  select count(*) into v_count from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.proname in ('save_job', 'job_counts') and not p.prosecdef;
  perform pg_temp.record('save_job and job_counts run with the signed-in person''s own rights', v_count = 2, format('%s of 2.', v_count));
  perform pg_temp.record('Only signed-in people can call them',
    not has_function_privilege('anon', 'public.job_counts()', 'execute')
      and not has_function_privilege('anon', 'public.save_job(uuid,uuid,boolean,text,text,text,text,integer,integer,jsonb)', 'execute')
      and has_function_privilege('authenticated', 'public.job_counts()', 'execute')
      and has_function_privilege('authenticated', 'public.save_job(uuid,uuid,boolean,text,text,text,text,integer,integer,jsonb)', 'execute'));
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

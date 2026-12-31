-- HireSorted: check that each person can create only one workspace.
--
-- Run it in the Supabase SQL editor (or with the MCP execute_sql tool) after
-- the migrations. Like two_companies.sql, the last step always stops with an
-- error that lists the results, which cancels every change the test made.
-- Nothing is left in the database.
--
-- The people and companies are invented:
--   Ayesha Siddiqui, admin of Chenab Logistics
--   Bilal Chaudhry, admin of Ravi Textiles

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

create function pg_temp.act_as_visitor()
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  execute 'set local role anon';
end;
$$;

create function pg_temp.act_as_test()
returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end;
$$;

insert into auth.users (id, email, aud, role) values
  ('a0000000-0000-4000-8000-00000000000a', 'ayesha@chenab-logistics.example', 'authenticated', 'authenticated'),
  ('b0000000-0000-4000-8000-00000000000b', 'bilal@ravi-textiles.example', 'authenticated', 'authenticated');

-- ---------------------------------------------------------------------------
-- The checks
-- ---------------------------------------------------------------------------

do $$
declare
  ayesha constant uuid := 'a0000000-0000-4000-8000-00000000000a';
  bilal constant uuid := 'b0000000-0000-4000-8000-00000000000b';
  v_first uuid;
  v_again uuid;
  v_bilal uuid;
  v_new uuid;
  v_count bigint;
  v_members bigint;
  v_templates bigint;
  v_name text;
  v_state text;
begin
  -- A signed-out visitor can't make a workspace.
  perform pg_temp.act_as_visitor();
  begin
    perform public.create_workspace('Nobody Ltd', 'Retail', '1–10', 'Pakistan', 'Nobody');
    v_state := 'allowed';
  exception when insufficient_privilege then
    v_state := 'refused';
  end;
  perform pg_temp.act_as_test();
  perform pg_temp.record('A signed-out visitor can''t create a workspace', v_state = 'refused', v_state);

  -- Ayesha sets up Chenab Logistics, then the same call comes again, as after
  -- a double click, with different details.
  perform pg_temp.act_as(ayesha);
  v_first := public.create_workspace('Chenab Logistics', 'Logistics and transport', '51–200', 'Pakistan', 'Ayesha Siddiqui');
  v_again := public.create_workspace('Chenab Logistics (again)', 'Retail', '1–10', 'Pakistan', 'Ayesha S');
  perform pg_temp.act_as_test();

  select count(*) into v_count from public.workspaces where created_by = ayesha;
  select count(*) into v_members from public.members where user_id = ayesha;
  select count(*) into v_templates from public.email_templates where workspace_id = v_first;
  select name into v_name from public.workspaces where id = v_first;
  perform pg_temp.record('A repeat call gives back the same workspace', v_first = v_again,
    format('first %s, again %s', v_first, v_again));
  perform pg_temp.record('A repeat call makes no second workspace, member or templates',
    v_count = 1 and v_members = 1 and v_templates = 3,
    format('%s workspaces, %s members, %s templates', v_count, v_members, v_templates));
  perform pg_temp.record('A repeat call leaves the details as they were', v_name = 'Chenab Logistics', v_name);

  -- Bilal still gets his own.
  perform pg_temp.act_as(bilal);
  v_bilal := public.create_workspace('Ravi Textiles', 'Manufacturing', '201–500', 'Pakistan', 'Bilal Chaudhry');
  perform pg_temp.act_as_test();
  perform pg_temp.record('Another person still gets their own workspace', v_bilal is not null and v_bilal <> v_first);

  -- Ayesha can't add a workspace around the function.
  perform pg_temp.act_as(ayesha);
  begin
    insert into public.workspaces (name, industry, size, country) values ('Side Door Ltd', 'Retail', '1–10', 'Pakistan');
    v_state := 'allowed';
  exception when insufficient_privilege then
    v_state := 'refused';
  end;
  perform pg_temp.act_as_test();
  perform pg_temp.record('People can''t add a workspace directly', v_state = 'refused', v_state);

  -- Even the database owner can't give one person two workspaces.
  begin
    insert into public.workspaces (name, industry, size, country, created_by)
    values ('Second Chenab', 'Retail', '1–10', 'Pakistan', ayesha);
    v_state := 'allowed';
  exception when unique_violation then
    v_state := 'refused';
  end;
  perform pg_temp.record('The database refuses a second workspace from the same person', v_state = 'refused', v_state);

  -- After deleting her workspace, Ayesha can start again.
  execute 'set local role service_role';
  perform public.delete_workspace(v_first, ayesha);
  perform pg_temp.act_as(ayesha);
  v_new := public.create_workspace('Chenab Logistics', 'Logistics and transport', '51–200', 'Pakistan', 'Ayesha Siddiqui');
  perform pg_temp.act_as_test();
  select count(*) into v_count from public.workspaces where created_by = ayesha;
  perform pg_temp.record('After deleting it, a person can create a new workspace',
    v_new is not null and v_new <> v_first and v_count = 1,
    format('%s workspaces', v_count));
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

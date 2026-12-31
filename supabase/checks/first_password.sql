-- HireSorted: check that confirming an email erases any earlier password.
--
-- Someone could sign up with another person's email before that person does.
-- Whatever password they chose must stop working the moment the real owner
-- proves the email is theirs.
--
-- Run it in the Supabase SQL editor (or with the MCP execute_sql tool) after
-- the migrations. The last step always stops with an error that lists the
-- results, which cancels every change the test made. Nothing is left in the
-- database.
--
-- The people are invented:
--   Hina Javed, whose email a stranger used first
--   Bilal Chaudhry, who already has a confirmed account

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

insert into auth.users (id, email, aud, role, encrypted_password, email_confirmed_at) values
  ('d0000000-0000-4000-8000-00000000000d', 'hina@indus-foods.example', 'authenticated', 'authenticated', 'stranger-hash', null),
  ('b0000000-0000-4000-8000-00000000000b', 'bilal@ravi-textiles.example', 'authenticated', 'authenticated', 'bilal-hash', now() - interval '1 day');

-- ---------------------------------------------------------------------------
-- The checks
-- ---------------------------------------------------------------------------

do $$
declare
  v_hina uuid := 'd0000000-0000-4000-8000-00000000000d';
  v_bilal uuid := 'b0000000-0000-4000-8000-00000000000b';
  v_password text;
  v_answer boolean;
  v_code text;
begin
  -- Other changes to an unconfirmed account leave its password alone.
  update auth.users set updated_at = now() where id = v_hina;
  select encrypted_password into v_password from auth.users where id = v_hina;
  perform pg_temp.record('Before the code, nothing is erased', v_password = 'stranger-hash', v_password);

  -- The owner types the code: Supabase fills in email_confirmed_at.
  update auth.users set email_confirmed_at = now() where id = v_hina;
  select encrypted_password into v_password from auth.users where id = v_hina;
  perform pg_temp.record('Accepting the code erases the stranger''s password', v_password is null, v_password);

  perform pg_temp.act_as(v_hina);
  select public.has_password() into v_answer;
  perform pg_temp.act_as_test();
  perform pg_temp.record('has_password() says no until one is chosen', v_answer = false, v_answer::text);

  -- The owner chooses a password. It stays, whatever happens next.
  update auth.users set encrypted_password = 'owner-hash' where id = v_hina;
  update auth.users set email_confirmed_at = now() + interval '1 minute' where id = v_hina;
  select encrypted_password into v_password from auth.users where id = v_hina;
  perform pg_temp.record('The owner''s own password is kept', v_password = 'owner-hash', v_password);

  perform pg_temp.act_as(v_hina);
  select public.has_password() into v_answer;
  perform pg_temp.act_as_test();
  perform pg_temp.record('has_password() says yes once it is chosen', v_answer = true, v_answer::text);

  -- Accounts that were confirmed before this rule are untouched.
  update auth.users set email_confirmed_at = now(), updated_at = now() where id = v_bilal;
  select encrypted_password into v_password from auth.users where id = v_bilal;
  perform pg_temp.record('An account that is already confirmed keeps its password', v_password = 'bilal-hash', v_password);

  -- Visitors can't ask.
  perform pg_temp.act_as_visitor();
  begin
    perform public.has_password();
    v_code := 'allowed';
  exception when others then
    v_code := sqlstate;
  end;
  perform pg_temp.act_as_test();
  perform pg_temp.record('Signed-out visitors can''t call has_password()', v_code = '42501', v_code);

  -- Signed-in people can't call the erasing function themselves.
  perform pg_temp.record(
    'Nobody can call the erasing function directly',
    not has_function_privilege('authenticated', 'private.forget_unproven_password()', 'execute')
      and not has_function_privilege('anon', 'private.forget_unproven_password()', 'execute')
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- The results. This error is on purpose: it cancels everything above.
-- ---------------------------------------------------------------------------

do $$
declare
  v_report text;
  v_failed int;
  v_total int;
begin
  select string_agg((case when passed then 'PASS  ' else 'FAIL  ' end) || check_name
      || case when passed then '' else '  -> ' || coalesce(detail, 'no detail') end, E'\n' order by n),
    count(*) filter (where not passed), count(*)
  into v_report, v_failed, v_total
  from pg_temp.test_results;

  raise exception E'TEST RESULTS: % of % passed\n%', v_total - v_failed, v_total, v_report;
end;
$$;

rollback;

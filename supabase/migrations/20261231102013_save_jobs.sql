-- ---------------------------------------------------------------------------
-- Saving a job together with its requirements
--
-- A job and its must-haves and nice-to-haves are saved in one step: if any
-- part is refused, nothing is saved. Both functions here run with the
-- signed-in person's own rights ("security invoker"), so the access rules on
-- the tables still decide what they can see and change. Signed-out visitors
-- can't call either of them. The earlier migrations stay as they were.
-- ---------------------------------------------------------------------------

-- p_requirements is a list in the order to show, such as
--   [{"id": "…", "label": "React", "kind": "must"}, {"label": "Figma", "kind": "nice"}]
-- "id" is only a hint for a requirement the job already has.
create function public.save_job(
  p_workspace uuid,
  p_job uuid,
  p_new boolean,
  p_code text,
  p_title text,
  p_city text,
  p_description text,
  p_min_years integer,
  p_max_years integer,
  p_requirements jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_job uuid;
  v_must bigint;
  v_nice bigint;
  v_all bigint;
  v_sent_ids text[];
  v_kept uuid[] := '{}';
  v_item record;
  v_requirement uuid;
begin
  if p_job is null or p_workspace is null then
    raise exception 'A job needs an id and a workspace.' using errcode = '22023';
  end if;
  if p_requirements is null or jsonb_typeof(p_requirements) <> 'array' then
    raise exception 'The requirements must be a list.' using errcode = '22023';
  end if;

  select
    count(*) filter (where r ->> 'kind' = 'must'),
    count(*) filter (where r ->> 'kind' = 'nice'),
    count(*),
    coalesce(array_agg(r ->> 'id') filter (where r ->> 'id' is not null), '{}')
  into v_must, v_nice, v_all, v_sent_ids
  from jsonb_array_elements(p_requirements) as r;

  if v_must + v_nice <> v_all then
    raise exception 'Each requirement is a must-have or a nice-to-have.' using errcode = '22023';
  end if;
  if v_must < 1 then
    raise exception 'A job needs at least one must-have.' using errcode = '22023';
  end if;
  if v_must > 20 or v_nice > 20 then
    raise exception 'A job can have at most 20 must-haves and 20 nice-to-haves.' using errcode = '22023';
  end if;

  -- Two calls for the same job wait for each other, so a double click can't
  -- run both halves at the same time.
  perform pg_advisory_xact_lock(hashtextextended(p_job::text, 0));

  if p_new then
    -- The form chooses the id, so a repeat call finds the job already there.
    insert into public.jobs (id, workspace_id, code, title, city, description, min_years, max_years)
    values (p_job, p_workspace, p_code, btrim(p_title), btrim(p_city), p_description, p_min_years, p_max_years)
    on conflict (id) do nothing
    returning id into v_job;
  end if;

  if v_job is null then
    update public.jobs
    set code = p_code,
        title = btrim(p_title),
        city = btrim(p_city),
        description = p_description,
        min_years = p_min_years,
        max_years = p_max_years
    where id = p_job and workspace_id = p_workspace
    returning id into v_job;
  end if;

  -- Deleted, or another company's job. The answer is the same for both.
  if v_job is null then
    raise exception 'This job isn''t in your workspace.' using errcode = 'P0002';
  end if;

  -- A requirement with the same words keeps its row and its id, because each
  -- candidate's results point at it. It may move between the two lists.
  -- Different words are a new requirement.
  for v_item in
    select btrim(t.r ->> 'label') as label, t.r ->> 'kind' as kind, t.r ->> 'id' as sent_id, t.n as position
    from jsonb_array_elements(p_requirements) with ordinality as t (r, n)
    order by t.n
  loop
    v_requirement := null;

    select q.id into v_requirement
    from public.job_requirements q
    where q.workspace_id = p_workspace
      and q.job_id = p_job
      and lower(q.label) = lower(v_item.label)
      and q.id <> all (v_kept)
      -- Leave a row alone if another item in the list asks for it by id.
      and (q.id::text = v_item.sent_id or q.id::text <> all (v_sent_ids))
    order by (q.id::text = v_item.sent_id) desc nulls last, (q.kind = v_item.kind) desc, q.position
    limit 1;

    if v_requirement is null then
      insert into public.job_requirements (workspace_id, job_id, label, kind, position)
      values (p_workspace, p_job, v_item.label, v_item.kind, v_item.position)
      returning id into v_requirement;
    else
      update public.job_requirements q
      set label = v_item.label, kind = v_item.kind, position = v_item.position
      where q.id = v_requirement
        and (q.label, q.kind, q.position::bigint) is distinct from (v_item.label, v_item.kind, v_item.position);
    end if;

    v_kept := v_kept || v_requirement;
  end loop;

  delete from public.job_requirements q
  where q.workspace_id = p_workspace
    and q.job_id = p_job
    and q.id <> all (v_kept);

  return v_job;
end;
$$;

comment on function public.save_job(uuid, uuid, boolean, text, text, text, text, integer, integer, jsonb) is
  'Adds or changes a job and its requirements in one step. Runs with the caller''s own rights.';

revoke all on function public.save_job(uuid, uuid, boolean, text, text, text, text, integer, integer, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.save_job(uuid, uuid, boolean, text, text, text, text, integer, integer, jsonb)
  to authenticated;

-- ---------------------------------------------------------------------------
-- How many candidates each job has, for the Jobs screen
--
-- Counts only the applications the person may see. A job with no candidates
-- isn't in the list.
-- ---------------------------------------------------------------------------

create function public.job_counts()
returns table (job_id uuid, total bigint, not_reviewed bigint, shortlisted bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    a.job_id,
    count(*),
    count(*) filter (where a.status = 'new'),
    count(*) filter (where a.status = 'shortlisted')
  from public.applications a
  group by a.job_id;
$$;

comment on function public.job_counts() is
  'Candidates per job, not reviewed yet and shortlisted. Runs with the caller''s own rights.';

revoke all on function public.job_counts() from public, anon, authenticated, service_role;
grant execute on function public.job_counts() to authenticated;

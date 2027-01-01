-- ---------------------------------------------------------------------------
-- Scoring CVs for each job with the company's own AI key
--
-- The earlier migrations stay as they were. This one adds:
--   * the scoring list: one line for each person in each job, so they're
--     scored once, by one worker, with three tries at most
--   * "check" as a result, for proof that isn't in the CV
--   * why scoring is waiting. Apart from reading, because the free plans count
--     each AI model on its own
--   * the functions the server uses for it. Only the server's secret key can
--     call those.
--
-- The AI's results are kept, not a score. The app works the score out from
-- them each time it's shown, with the rules in src/lib/candidates.ts. So a
-- requirement that's removed or moved changes the score at once, without the
-- AI, and a score can never be out of date.
--
-- Nothing that's already stored is changed or removed.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- requirement_results: proof that isn't in the CV
-- ---------------------------------------------------------------------------

alter table public.requirement_results
  drop constraint requirement_results_result_check,
  -- "check" is when the AI said it's there, but its proof isn't in the CV. It
  -- gets no points, and HR looks at it.
  add constraint requirement_results_result_check check (result in ('met', 'partly', 'missing', 'check'));

comment on table public.requirement_results is
  'For each application and requirement: met, partly met, missing or to check, and the CV line that proves it. All results of one application come from the same CV: scorings.reading_id.';

comment on column public.applications.score is
  'Not filled in. The app works the score out from requirement_results each time, so it always fits the requirements.';
comment on column public.applications.score_label is 'Not filled in. See score.';
comment on column public.applications.experience_label is 'Not filled in. The app counts scorings.relevant_work, because a current job goes on.';
comment on column public.applications.relevant_years is 'Not filled in. See experience_label.';

-- ---------------------------------------------------------------------------
-- scorings: the scoring list
-- ---------------------------------------------------------------------------

alter table public.cv_readings
  add constraint cv_readings_workspace_id_id_key unique (workspace_id, id);

create table public.scorings (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  application_id uuid not null,
  job_id uuid not null,
  -- "paused" waits until HR asks for it: the job is closed, or a requirement
  -- was changed and people would be checked again.
  status text not null default 'waiting' check (status in ('waiting', 'paused', 'working', 'done', 'failed')),
  -- HR asked for it, so it goes on, also when the job is closed.
  asked boolean not null default false,
  attempts smallint not null default 0,
  -- How often the AI company didn't answer. That isn't a try, but it ends at some point.
  no_answers smallint not null default 0,
  -- Whoever is working on it holds this ticket, until this time. An old
  -- ticket can't save anything.
  ticket uuid,
  work_until timestamptz,
  -- Why the last try didn't work, and with which CV.
  problem text check (problem in ('slow', 'answer', 'refused', 'file', 'long', 'empty', 'down', 'ours')),
  tried_reading uuid,
  -- The CV all the results come from. Empty until the first results are saved.
  reading_id uuid,
  -- Who checked it last.
  provider text check (provider in ('openai', 'anthropic', 'google')),
  model text check (char_length(model) <= 100),
  -- Read from a picture, so there was no text to compare the proof with.
  from_scan boolean not null default false,
  -- The jobs in the CV that are relevant to this job, in the same form as
  -- candidates.work_history, and the job title they were compared with.
  relevant_work jsonb not null default '[]' check (jsonb_typeof(relevant_work) = 'array'),
  compared_title text check (char_length(compared_title) <= 200),
  queued_at timestamptz not null default now(),
  last_tried_at timestamptz,
  finished_at timestamptz,
  primary key (workspace_id, application_id),
  foreign key (workspace_id, application_id) references public.applications (workspace_id, id) on delete cascade,
  foreign key (workspace_id, job_id) references public.jobs (workspace_id, id) on delete cascade,
  foreign key (workspace_id, reading_id) references public.cv_readings (workspace_id, id) on delete cascade
);

comment on table public.scorings is 'Each person the AI checks for each job: how far it is, from which CV, and which of their jobs count.';

create index scorings_job_idx on public.scorings (workspace_id, job_id, status);
create index scorings_reading_idx on public.scorings (workspace_id, reading_id);
create index scorings_open_idx on public.scorings (workspace_id, attempts, queued_at)
  where status in ('waiting', 'working');

create trigger keep_workspace before update on public.scorings
  for each row execute function private.keep_workspace();

alter table public.scorings enable row level security;
revoke all on table public.scorings from anon, authenticated, service_role;
grant select (workspace_id, application_id, job_id, status, problem, reading_id, provider, from_scan, relevant_work,
  compared_title, queued_at, finished_at) on table public.scorings to authenticated;
grant select, insert, update, delete on table public.scorings to service_role;

create policy "Members can see how people are scored"
  on public.scorings for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));

-- ---------------------------------------------------------------------------
-- job_requirements: other words need a new check
-- ---------------------------------------------------------------------------

-- save_job() already gives other words a new line. This is for a change made
-- directly in the table: the results of the old words must not stay.
create function private.other_words_other_results()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.requirement_results r
  where r.workspace_id = old.workspace_id and r.requirement_id = old.id;
  return new;
end;
$$;

revoke all on function private.other_words_other_results() from public, anon, authenticated, service_role;

create trigger other_words_other_results after update of label, job_id on public.job_requirements
  for each row
  when (lower(btrim(new.label)) is distinct from lower(btrim(old.label)) or new.job_id is distinct from old.job_id)
  execute function private.other_words_other_results();

-- ---------------------------------------------------------------------------
-- ai_keys: why scoring is waiting
-- ---------------------------------------------------------------------------

alter table public.ai_keys
  add column score_held_for text check (score_held_for in ('key', 'access', 'credit', 'limit', 'down', 'scanner', 'ours')),
  add column score_held_until timestamptz,
  add column score_held_times smallint not null default 0;

-- A new key starts both lists again at once.
create or replace function private.new_key_starts_again()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.held_for := null;
  new.held_until := null;
  new.held_times := 0;
  new.score_held_for := null;
  new.score_held_until := null;
  new.score_held_times := 0;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Filling the scoring list
-- ---------------------------------------------------------------------------

-- Looks at everyone in every job whose CV was read, and finds out who isn't
-- finished. p_requirements are the requirements the AI may check: the app
-- leaves out what a CV can't prove, and what may not be asked.
--
-- By itself: people who are new in an open job, and people with a newer CV.
-- Only when HR asks: a closed job, and people who were already scored when a
-- requirement or the job's title changed.
create function public.queue_scores(p_workspace uuid, p_requirements uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.lock_imports(p_workspace);
  with found as (
    select a.id, a.job_id, r.id as reading, j.status = 'open' as is_open, s.application_id is null as is_new,
      s.status as was, s.asked, s.tried_reading,
      case
        when s.reading_id is distinct from r.id or s.application_id is null then 'all'
        when lower(btrim(s.compared_title)) is distinct from lower(btrim(j.title)) and jsonb_array_length(c.work_history) > 0 then 'some'
        when exists (
          select 1 from public.job_requirements q
          where q.workspace_id = p_workspace and q.job_id = a.job_id and q.id = any (p_requirements)
            and not exists (
              select 1 from public.requirement_results x
              where x.workspace_id = p_workspace and x.application_id = a.id and x.requirement_id = q.id
            )
        ) then 'some'
      end as need
    from public.applications a
    join public.jobs j on j.workspace_id = p_workspace and j.id = a.job_id
    join public.candidates c on c.workspace_id = p_workspace and c.id = a.candidate_id
    join public.cv_readings r on r.workspace_id = p_workspace and r.candidate_id = a.candidate_id and r.shown
    left join public.scorings s on s.workspace_id = p_workspace and s.application_id = a.id
    where a.workspace_id = p_workspace and s.status is distinct from 'working'
  ),
  next as (
    select f.*,
      case
        when f.need is null then 'done'
        when f.was = 'failed' and (f.need = 'some' or f.tried_reading = f.reading) then 'failed'
        when f.was = 'waiting' and f.asked then 'waiting'
        when f.need = 'all' and f.is_open then 'waiting'
        else 'paused'
      end as becomes
    from found f
  )
  insert into public.scorings as s (workspace_id, application_id, job_id, status)
  select p_workspace, n.id, n.job_id, n.becomes
  from next n
  where n.is_new or n.becomes is distinct from n.was
  on conflict (workspace_id, application_id) do update
  set status = excluded.status, asked = false, attempts = 0, no_answers = 0, problem = null, last_tried_at = null,
      queued_at = case when excluded.status = 'done' then s.queued_at else now() end,
      finished_at = case when excluded.status = 'done' then coalesce(s.finished_at, now()) end;
end;
$$;

-- For "Score 12 people", "Check 12 people again" and "Try again". HR asked, so
-- paused and failed people go in the list. An empty p_people is everyone in
-- this job, and p_again only the ones who were checked before. Gives back how
-- many.
create function public.start_scores(p_workspace uuid, p_requirements uuid[], p_job uuid, p_people uuid[], p_again boolean)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform public.queue_scores(p_workspace, p_requirements);
  update public.scorings s
  set status = 'waiting', asked = true, attempts = 0, no_answers = 0, problem = null, queued_at = now(), last_tried_at = null, finished_at = null
  from public.applications a
  where s.workspace_id = p_workspace and s.job_id = p_job and s.status in ('paused', 'failed')
    and a.workspace_id = p_workspace and a.id = s.application_id
    and (p_people is null or a.candidate_id = any (p_people))
    and (not p_again or s.reading_id is not null);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Working through the list
-- ---------------------------------------------------------------------------

-- Gives the next few people to whoever asks, and nobody else. Only one group
-- runs at a time for each company, so a double click or two tabs share the
-- work instead of paying twice. p_now is for the "Try again now" button.
--
-- "have" are the requirements that were checked with this same CV, and
-- "compared" says their jobs were compared with this same title. The AI isn't
-- asked about those again.
create function public.claim_scores(p_workspace uuid, p_most integer, p_seconds integer, p_now boolean)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_key public.ai_keys;
  v_ticket uuid := gen_random_uuid();
  v_items jsonb;
begin
  perform private.lock_imports(p_workspace);
  select k.* into v_key from public.ai_keys k where k.workspace_id = p_workspace;
  if not found then
    return jsonb_build_object('answer', 'no-key');
  end if;

  -- Work that was cut off, for example by a crash. The AI may have been paid
  -- for it, so it stays a try.
  update public.scorings s
  set status = case when s.attempts >= 3 then 'failed' else 'waiting' end,
      problem = coalesce(s.problem, 'ours'),
      finished_at = case when s.attempts >= 3 then now() end,
      ticket = null, work_until = null
  where s.workspace_id = p_workspace and s.status = 'working' and s.work_until < now();

  if exists (select 1 from public.scorings s where s.workspace_id = p_workspace and s.status = 'working') then
    return jsonb_build_object('answer', 'busy');
  end if;

  -- A file with a virus is never opened.
  update public.scorings s
  set status = 'failed', problem = 'file', tried_reading = r.id, finished_at = now()
  from public.applications a, public.cv_readings r, public.cv_files f
  where s.workspace_id = p_workspace and s.status = 'waiting'
    and a.workspace_id = p_workspace and a.id = s.application_id
    and r.workspace_id = p_workspace and r.candidate_id = a.candidate_id and r.shown
    and f.workspace_id = p_workspace and f.id = r.cv_file_id and f.scan_status = 'infected';

  if not exists (select 1 from public.scorings s where s.workspace_id = p_workspace and s.status = 'waiting') then
    return jsonb_build_object('answer', 'idle');
  end if;
  if v_key.score_held_until > now() then
    if not p_now then
      return jsonb_build_object('answer', 'held', 'reason', v_key.score_held_for, 'seconds',
        case when isfinite(v_key.score_held_until) then ceil(extract(epoch from v_key.score_held_until - now())) end);
    end if;
    update public.ai_keys k set score_held_until = now() where k.workspace_id = p_workspace;
  end if;

  with next as (
    select s.application_id, r.id as reading
    from public.scorings s
    join public.applications a on a.workspace_id = p_workspace and a.id = s.application_id
    join public.cv_readings r on r.workspace_id = p_workspace and r.candidate_id = a.candidate_id and r.shown
    where s.workspace_id = p_workspace and s.status = 'waiting'
    order by s.attempts, s.last_tried_at nulls first, s.queued_at, s.application_id
    limit p_most
  ),
  taken as (
    update public.scorings s
    set status = 'working', ticket = v_ticket, attempts = s.attempts + 1, last_tried_at = now(), tried_reading = next.reading,
        work_until = now() + make_interval(secs => p_seconds)
    from next
    where s.workspace_id = p_workspace and s.application_id = next.application_id
    returning s.*
  )
  select jsonb_agg(jsonb_build_object(
    'id', t.application_id,
    'reading', t.tried_reading,
    'file', jsonb_build_object('id', f.id, 'storage_path', f.storage_path, 'file_name', f.file_name,
      'file_type', f.file_type, 'scan_status', f.scan_status),
    'person', jsonb_build_object('full_name', c.full_name, 'email', c.email, 'phone', c.phone),
    'work', c.work_history,
    'title', j.title,
    'requirements', (
      select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'label', q.label) order by q.kind, q.position, q.id), '[]')
      from public.job_requirements q
      where q.workspace_id = p_workspace and q.job_id = t.job_id
    ),
    'have', case when t.reading_id = t.tried_reading then (
      select coalesce(jsonb_agg(x.requirement_id), '[]')
      from public.requirement_results x
      where x.workspace_id = p_workspace and x.application_id = t.application_id
    ) else '[]'::jsonb end,
    'compared', t.reading_id is not distinct from t.tried_reading
      and lower(btrim(t.compared_title)) is not distinct from lower(btrim(j.title))
  ) order by t.queued_at, t.application_id)
  into v_items
  from taken t
  join public.applications a on a.workspace_id = p_workspace and a.id = t.application_id
  join public.candidates c on c.workspace_id = p_workspace and c.id = a.candidate_id
  join public.jobs j on j.workspace_id = p_workspace and j.id = t.job_id
  join public.cv_readings r on r.workspace_id = p_workspace and r.id = t.tried_reading
  join public.cv_files f on f.workspace_id = p_workspace and f.id = r.cv_file_id;

  if v_items is null then
    return jsonb_build_object('answer', 'idle');
  end if;
  return jsonb_build_object('answer', 'work', 'ticket', v_ticket, 'items', v_items);
end;
$$;

-- Puts people back in the list. The same rules as release_readings().
create function public.release_scores(
  p_workspace uuid,
  p_ticket uuid,
  p_applications uuid[],
  p_problem text,
  p_hold text,
  p_hold_seconds integer,
  p_key timestamptz
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.lock_imports(p_workspace);
  update public.scorings s
  set status = case when n.is_last then 'failed' else 'waiting' end,
      finished_at = case when n.is_last then now() end,
      problem = case when p_hold = 'down' then 'down' else coalesce(p_problem, s.problem) end,
      no_answers = s.no_answers + case when p_hold = 'down' then 1 else 0 end,
      attempts = case when p_problem is null then greatest(s.attempts - 1, 0) else s.attempts end,
      ticket = null, work_until = null
  from (
    select w.application_id,
      coalesce(
        p_problem in ('file', 'long', 'empty') or p_problem is not null and w.attempts >= 3,
        p_hold = 'down' and w.no_answers >= 19,
        false
      ) as is_last
    from public.scorings w
    where w.workspace_id = p_workspace and w.application_id = any (p_applications) and w.ticket = p_ticket and w.status = 'working'
  ) n
  where s.workspace_id = p_workspace and s.application_id = n.application_id;

  if p_hold is not null then
    update public.ai_keys k
    set score_held_for = p_hold,
        score_held_times = least(k.score_held_times + 1, 20),
        score_held_until = case
          when p_hold in ('key', 'access') then 'infinity'
          when p_hold_seconds is not null then now() + make_interval(secs => least(p_hold_seconds, 90000))
          else now() + make_interval(secs => case p_hold
            when 'credit' then least(300 * 2 ^ least(k.score_held_times, 10), 3600)
            when 'limit' then least(60 * 2 ^ least(k.score_held_times, 10), 3600)
            when 'scanner' then 600
            else least(30 * 2 ^ least(k.score_held_times, 10), 900)
          end)
        end
    where k.workspace_id = p_workspace and k.added_at = p_key;
  end if;
end;
$$;

-- Saves what the AI found for one person, in one step. Old and new results are
-- never mixed:
--   * With another CV than before, all the old results go first.
--   * If a newer CV was read meanwhile, nothing is saved and they're checked
--     again with that one: "again".
--   * A result is only kept when the requirement is still there, with the same
--     words.
--   * If requirements were added or the title changed meanwhile, they go back
--     in the list for just that. It isn't a try: "more".
-- Nothing is saved with an old ticket, or when the person was deleted: "gone".
create function public.save_scores(p_workspace uuid, p_application uuid, p_ticket uuid, p_result jsonb)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_scoring public.scorings;
  v_title text;
  v_more boolean;
  n record;
begin
  perform private.lock_imports(p_workspace);
  select s.* into v_scoring from public.scorings s
  where s.workspace_id = p_workspace and s.application_id = p_application and s.ticket = p_ticket and s.status = 'working'
  for update;
  if not found then
    return 'gone';
  end if;

  select * into n from jsonb_to_record(p_result) as x (
    reading uuid, title text, seen uuid[], results jsonb, relevant_work jsonb, from_scan boolean, provider text, model text
  );

  if not exists (
    select 1 from public.cv_readings r
    join public.applications a on a.workspace_id = p_workspace and a.id = p_application
    where r.workspace_id = p_workspace and r.id = n.reading and r.candidate_id = a.candidate_id and r.shown
  ) then
    update public.scorings s
    set status = 'waiting', asked = true, attempts = 0, problem = null, ticket = null, work_until = null
    where s.workspace_id = p_workspace and s.application_id = p_application;
    return 'again';
  end if;

  if v_scoring.reading_id is distinct from n.reading then
    delete from public.requirement_results x where x.workspace_id = p_workspace and x.application_id = p_application;
  end if;
  insert into public.requirement_results as x (workspace_id, application_id, requirement_id, result, evidence)
  select p_workspace, p_application, q.id, y.result, y.evidence
  from jsonb_to_recordset(n.results) as y (requirement uuid, label text, result text, evidence text)
  join public.job_requirements q on q.workspace_id = p_workspace and q.job_id = v_scoring.job_id and q.id = y.requirement
    and lower(btrim(q.label)) = lower(btrim(y.label))
  on conflict (workspace_id, application_id, requirement_id) do update
  set result = excluded.result, evidence = excluded.evidence;

  select j.title into v_title from public.jobs j where j.workspace_id = p_workspace and j.id = v_scoring.job_id;
  v_more := lower(btrim(v_title)) is distinct from lower(btrim(n.title)) or exists (
    select 1 from public.job_requirements q
    where q.workspace_id = p_workspace and q.job_id = v_scoring.job_id and q.id <> all (n.seen)
  );

  update public.scorings s
  set status = case when v_more then 'waiting' else 'done' end,
      asked = v_more,
      attempts = case when v_more then 0 else s.attempts end,
      problem = null,
      reading_id = n.reading,
      -- Empty when the AI was only asked about a requirement.
      relevant_work = coalesce(n.relevant_work, s.relevant_work),
      compared_title = case when n.relevant_work is null then s.compared_title else n.title end,
      from_scan = n.from_scan,
      provider = coalesce(n.provider, s.provider),
      model = coalesce(n.model, s.model),
      finished_at = case when v_more then null else now() end,
      ticket = null, work_until = null
  where s.workspace_id = p_workspace and s.application_id = p_application;

  -- It works, so the next wait is a short one again.
  if n.provider is not null then
    update public.ai_keys k set score_held_for = null, score_held_until = null, score_held_times = 0
    where k.workspace_id = p_workspace and k.score_held_times > 0;
  end if;
  return case when v_more then 'more' else 'saved' end;
end;
$$;

-- "Scoring 4 of 20" for each job that has people in the list: how many are
-- left, and how many were finished since the oldest of those joined it.
create function public.scoring_progress(p_workspace uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with open as (
    select s.job_id, count(*) as n, min(s.queued_at) as since
    from public.scorings s
    where s.workspace_id = p_workspace and s.status in ('waiting', 'working')
    group by s.job_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'job', o.job_id,
    'left', o.n,
    'scored', (select count(*) from public.scorings s
      where s.workspace_id = p_workspace and s.job_id = o.job_id and s.status = 'done' and s.finished_at >= o.since),
    'failed', (select count(*) from public.scorings s
      where s.workspace_id = p_workspace and s.job_id = o.job_id and s.status = 'failed' and s.finished_at >= o.since)
  ) order by o.since, o.job_id), '[]')
  from open o;
$$;

-- ---------------------------------------------------------------------------
-- Only the server's secret key can call any of these
-- ---------------------------------------------------------------------------

revoke all on function public.queue_scores(uuid, uuid[]) from public, anon, authenticated, service_role;
revoke all on function public.start_scores(uuid, uuid[], uuid, uuid[], boolean) from public, anon, authenticated, service_role;
revoke all on function public.claim_scores(uuid, integer, integer, boolean) from public, anon, authenticated, service_role;
revoke all on function public.release_scores(uuid, uuid, uuid[], text, text, integer, timestamptz)
  from public, anon, authenticated, service_role;
revoke all on function public.save_scores(uuid, uuid, uuid, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.scoring_progress(uuid) from public, anon, authenticated, service_role;

grant execute on function public.queue_scores(uuid, uuid[]) to service_role;
grant execute on function public.start_scores(uuid, uuid[], uuid, uuid[], boolean) to service_role;
grant execute on function public.claim_scores(uuid, integer, integer, boolean) to service_role;
grant execute on function public.release_scores(uuid, uuid, uuid[], text, text, integer, timestamptz) to service_role;
grant execute on function public.save_scores(uuid, uuid, uuid, jsonb) to service_role;
grant execute on function public.scoring_progress(uuid) to service_role;

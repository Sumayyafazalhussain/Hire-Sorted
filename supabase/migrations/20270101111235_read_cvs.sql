-- ---------------------------------------------------------------------------
-- Reading CVs with the company's own AI key
--
-- The earlier migrations stay as they were. This one adds:
--   * the reading list, so each CV is read once, by one worker, with three
--     tries at most
--   * what the AI read, and what HR should check
--   * why reading is waiting, when the key or the AI company is the problem
--   * the functions the server uses for it. Only the server's secret key can
--     call those.
--
-- It also takes rights away: people can no longer change scores, requirement
-- results or the details of candidates directly in the database. They can add
-- someone to a job, and change the status and the notes.
--
-- Nothing that's already stored is changed or removed.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- candidates: the jobs from the CV
-- ---------------------------------------------------------------------------

alter table public.candidates
  -- Newest first: [{"title": "...", "company": "...", "start": "2023-11",
  -- "end": "2025-02", "current": false}]. A date can be a year only, or null.
  add column work_history jsonb not null default '[]' check (jsonb_typeof(work_history) = 'array');

comment on column public.candidates.years_experience is
  'Counted by the app from the dates in work_history, on the day the CV was read. The app counts again when it shows them, because a current job goes on.';

-- ---------------------------------------------------------------------------
-- cv_readings: the reading list, and what came out of it
-- ---------------------------------------------------------------------------

alter table public.cv_files
  add constraint cv_files_workspace_id_id_key unique (workspace_id, id);

create table public.cv_readings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  candidate_id uuid not null,
  cv_file_id uuid not null,
  -- The fingerprint of the file. The same file is never sent to the AI twice.
  sha256 text,
  -- "skipped" is never read: a cover letter, a certificate, or a second copy
  -- of a CV that's already in the list.
  status text not null default 'waiting' check (status in ('waiting', 'working', 'done', 'failed', 'skipped')),
  attempts smallint not null default 0,
  -- How often the AI company didn't answer. That isn't the CV's fault, so it
  -- isn't a try, but it ends at some point.
  no_answers smallint not null default 0,
  -- Whoever is working on it holds this ticket, until this time. An old
  -- ticket can't save anything.
  ticket uuid,
  work_until timestamptz,
  -- Why the last try didn't work.
  problem text check (problem in ('slow', 'answer', 'refused', 'file', 'long', 'empty', 'down', 'ours')),
  -- Who read it.
  provider text check (provider in ('openai', 'anthropic', 'google')),
  model text check (char_length(model) <= 100),
  -- Read from a picture, so there was no text to compare the answer with.
  from_scan boolean not null default false,
  -- The details of the person come from this CV.
  shown boolean not null default false,
  -- Small notes for HR: words hidden in the file, words written for an AI,
  -- or a CV so long that only its first part was read.
  notes text[] not null default '{}' check (notes <@ array['hidden-text', 'for-ai', 'long']),
  -- What the AI said, but what isn't in the CV. The old details stay.
  to_check text[] not null default '{}' check (to_check <@ array['name', 'email', 'phone']),
  -- The checked answer, kept so the same file doesn't have to be paid for again.
  answer jsonb check (jsonb_typeof(answer) = 'object'),
  queued_at timestamptz not null default now(),
  last_tried_at timestamptz,
  finished_at timestamptz,
  unique (workspace_id, cv_file_id),
  constraint cv_readings_shown_when_done check (not shown or status = 'done'),
  foreign key (workspace_id, candidate_id) references public.candidates (workspace_id, id) on delete cascade,
  foreign key (workspace_id, cv_file_id) references public.cv_files (workspace_id, id) on delete cascade
);

comment on table public.cv_readings is 'Each CV the AI reads: how far it is, and what HR should check. Never read twice.';

-- One file of one person is in the list once.
create unique index cv_readings_one_file_idx on public.cv_readings (workspace_id, candidate_id, sha256)
  where status <> 'skipped';
create index cv_readings_candidate_idx on public.cv_readings (workspace_id, candidate_id);
create unique index cv_readings_one_shown_idx on public.cv_readings (workspace_id, candidate_id) where shown;
create index cv_readings_sha256_idx on public.cv_readings (workspace_id, sha256) where status = 'done';
create index cv_readings_open_idx on public.cv_readings (workspace_id, attempts, queued_at)
  where status in ('waiting', 'working');

create trigger keep_workspace before update on public.cv_readings
  for each row execute function private.keep_workspace();

alter table public.cv_readings enable row level security;
revoke all on table public.cv_readings from anon, authenticated, service_role;
-- People see how far it is and what to check. Not the answer itself, which
-- only the server needs.
grant select (id, workspace_id, candidate_id, cv_file_id, status, problem, provider, from_scan, shown, notes, to_check,
  queued_at, finished_at) on table public.cv_readings to authenticated;
grant select, insert, update, delete on table public.cv_readings to service_role;

create policy "Members can see how their CVs are read"
  on public.cv_readings for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));

-- ---------------------------------------------------------------------------
-- ai_keys: why reading is waiting
-- ---------------------------------------------------------------------------

alter table public.ai_keys
  add column held_for text check (held_for in ('key', 'access', 'credit', 'limit', 'down', 'scanner', 'ours')),
  -- "infinity" is until an admin changes the key, or someone tries again.
  add column held_until timestamptz,
  -- How often in a row, so each wait is longer than the one before.
  add column held_times smallint not null default 0;

-- A new key starts again at once. save_ai_key() always sets added_at.
create function private.new_key_starts_again()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.held_for := null;
  new.held_until := null;
  new.held_times := 0;
  return new;
end;
$$;

revoke all on function private.new_key_starts_again() from public, anon, authenticated, service_role;

create trigger new_key_starts_again before update of added_at on public.ai_keys
  for each row execute function private.new_key_starts_again();

-- ---------------------------------------------------------------------------
-- Rights: what the AI and the app work out is written by the server only
-- ---------------------------------------------------------------------------

drop policy "Members can change their candidates" on public.candidates;
revoke update on table public.candidates from authenticated;

drop policy "Members can delete their applications" on public.applications;
revoke insert, update, delete on table public.applications from authenticated;
grant insert (workspace_id, job_id, candidate_id) on table public.applications to authenticated;
grant update (status, notes) on table public.applications to authenticated;

drop policy "Members can add requirement results" on public.requirement_results;
drop policy "Members can change their requirement results" on public.requirement_results;
drop policy "Members can delete their requirement results" on public.requirement_results;
revoke insert, update, delete on table public.requirement_results from authenticated;

-- ---------------------------------------------------------------------------
-- Filling the reading list
-- ---------------------------------------------------------------------------

-- The files of the next few people who have a file that isn't in the list yet.
-- The server looks at the words to find out which one is the CV.
create function public.unsorted_cv_files(p_workspace uuid, p_people integer)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with next as (
    select distinct f.candidate_id
    from public.cv_files f
    where f.workspace_id = p_workspace
      and not exists (select 1 from public.cv_readings r where r.workspace_id = p_workspace and r.cv_file_id = f.id)
    limit p_people
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', f.id,
    'person', f.candidate_id,
    'email', f.inbox_message_id,
    'name', f.file_name,
    'type', f.file_type,
    'text', left(f.extracted_text, 20000),
    'sorted', r.id is not null,
    'chosen', r.id is not null and r.status <> 'skipped'
  ) order by f.created_at, f.id), '[]')
  from next n
  join public.cv_files f on f.workspace_id = p_workspace and f.candidate_id = n.candidate_id
  left join public.cv_readings r on r.workspace_id = p_workspace and r.cv_file_id = f.id;
$$;

-- Puts files in the list: [{"id": "...", "read": true}]. A second copy of a
-- file this person already has in it is skipped. Two copies in one call: the
-- second one comes back in the next call, and is skipped then.
create function public.queue_readings(p_workspace uuid, p_files jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.lock_imports(p_workspace);
  insert into public.cv_readings (workspace_id, candidate_id, cv_file_id, sha256, status)
  select p_workspace, f.candidate_id, f.id, f.sha256,
    case when n.read and f.scan_status <> 'infected' and not exists (
      select 1 from public.cv_readings r
      where r.workspace_id = p_workspace and r.candidate_id = f.candidate_id and r.sha256 = f.sha256 and r.status <> 'skipped'
    ) then 'waiting' else 'skipped' end
  from jsonb_to_recordset(p_files) as n (id uuid, read boolean)
  join public.cv_files f on f.workspace_id = p_workspace and f.id = n.id
  order by f.created_at, f.id
  on conflict do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- Working through the list
-- ---------------------------------------------------------------------------

-- Gives the next few CVs to whoever asks, and nobody else. Only one group runs
-- at a time for each company, so a double click or two tabs share the work
-- instead of paying twice. p_now is for the "Try again now" button.
--
-- "known" is the answer for the very same file, when someone else sent it too.
-- Then the AI isn't asked.
create function public.claim_readings(p_workspace uuid, p_most integer, p_seconds integer, p_now boolean)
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
  update public.cv_readings r
  set status = case when r.attempts >= 3 then 'failed' else 'waiting' end,
      problem = coalesce(r.problem, 'ours'),
      finished_at = case when r.attempts >= 3 then now() end,
      ticket = null, work_until = null
  where r.workspace_id = p_workspace and r.status = 'working' and r.work_until < now();

  -- A file with a virus is never opened.
  update public.cv_readings r
  set status = 'skipped'
  from public.cv_files f
  where r.workspace_id = p_workspace and r.status = 'waiting'
    and f.workspace_id = p_workspace and f.id = r.cv_file_id and f.scan_status = 'infected';

  if exists (select 1 from public.cv_readings r where r.workspace_id = p_workspace and r.status = 'working') then
    return jsonb_build_object('answer', 'busy');
  end if;
  if not exists (select 1 from public.cv_readings r where r.workspace_id = p_workspace and r.status = 'waiting') then
    return jsonb_build_object('answer', 'idle');
  end if;
  if v_key.held_until > now() then
    if not p_now then
      return jsonb_build_object('answer', 'held', 'reason', v_key.held_for, 'seconds',
        case when isfinite(v_key.held_until) then ceil(extract(epoch from v_key.held_until - now())) end);
    end if;
    update public.ai_keys k set held_until = now() where k.workspace_id = p_workspace;
  end if;

  with next as (
    select n.id from (
      -- The same file of two people: one now, and the other one gets its answer.
      select distinct on (coalesce(r.sha256, r.id::text)) r.id, r.attempts, r.last_tried_at, r.queued_at
      from public.cv_readings r
      where r.workspace_id = p_workspace and r.status = 'waiting'
      order by coalesce(r.sha256, r.id::text), r.attempts, r.queued_at, r.id
    ) n
    order by n.attempts, n.last_tried_at nulls first, n.queued_at, n.id
    limit p_most
  ),
  taken as (
    update public.cv_readings r
    set status = 'working', ticket = v_ticket, attempts = r.attempts + 1, last_tried_at = now(),
        work_until = now() + make_interval(secs => p_seconds)
    from next
    where r.workspace_id = p_workspace and r.id = next.id
    returning r.*
  )
  select jsonb_agg(jsonb_build_object(
    'id', t.id,
    'file', jsonb_build_object('id', f.id, 'storage_path', f.storage_path, 'file_name', f.file_name,
      'file_type', f.file_type, 'scan_status', f.scan_status),
    'person', jsonb_build_object('full_name', c.full_name, 'email', c.email, 'phone', c.phone, 'details_from', c.details_from),
    'known', (
      select jsonb_build_object('answer', o.answer, 'provider', o.provider, 'model', o.model)
      from public.cv_readings o
      where o.workspace_id = p_workspace and o.sha256 = t.sha256 and o.status = 'done' and o.answer is not null
      limit 1
    )
  ) order by t.queued_at, t.id)
  into v_items
  from taken t
  join public.cv_files f on f.workspace_id = p_workspace and f.id = t.cv_file_id
  join public.candidates c on c.workspace_id = p_workspace and c.id = t.candidate_id;

  return jsonb_build_object('answer', 'work', 'ticket', v_ticket, 'items', v_items);
end;
$$;

-- Puts CVs back in the list.
--   p_problem: the try didn't work. The third one is the last, and the first
--     one already when trying again can't help.
--   p_hold: every CV waits, because of the key or the AI company. That isn't
--     a try. p_hold_seconds is how long the company asked us to wait. Without
--     it each wait is longer than the last one.
--   Neither: there was no time left to start.
-- p_key is when the key that was used was saved. If it was changed meanwhile,
-- the new key doesn't wait for the old one's problem.
create function public.release_readings(
  p_workspace uuid,
  p_ticket uuid,
  p_readings uuid[],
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
  update public.cv_readings r
  set status = case when n.is_last then 'failed' else 'waiting' end,
      finished_at = case when n.is_last then now() end,
      problem = case when p_hold = 'down' then 'down' else coalesce(p_problem, r.problem) end,
      no_answers = r.no_answers + case when p_hold = 'down' then 1 else 0 end,
      attempts = case when p_problem is null then greatest(r.attempts - 1, 0) else r.attempts end,
      ticket = null, work_until = null
  from (
    select w.id,
      coalesce(
        -- A file that can't be read, is too long or has no words stays that way.
        p_problem in ('file', 'long', 'empty') or p_problem is not null and w.attempts >= 3,
        p_hold = 'down' and w.no_answers >= 19,
        false
      ) as is_last
    from public.cv_readings w
    where w.workspace_id = p_workspace and w.id = any (p_readings) and w.ticket = p_ticket and w.status = 'working'
  ) n
  where r.workspace_id = p_workspace and r.id = n.id;

  if p_hold is not null then
    update public.ai_keys k
    set held_for = p_hold,
        held_times = least(k.held_times + 1, 20),
        held_until = case
          -- Trying again by itself can't help.
          when p_hold in ('key', 'access') then 'infinity'
          when p_hold_seconds is not null then now() + make_interval(secs => least(p_hold_seconds, 86400))
          else now() + make_interval(secs => case p_hold
            when 'credit' then least(300 * 2 ^ least(k.held_times, 10), 3600)
            when 'limit' then least(60 * 2 ^ least(k.held_times, 10), 3600)
            when 'scanner' then 600
            else least(30 * 2 ^ least(k.held_times, 10), 900)
          end)
        end
    where k.workspace_id = p_workspace and k.added_at = p_key;
  end if;
end;
$$;

-- Saves what the AI read, in one step: what happened with this CV, and the
-- details of the person. Nothing is saved with an old ticket, or when the
-- person was deleted meanwhile.
--
-- An older CV that's read later doesn't replace the details of a newer one.
-- If the email address now belongs to someone else too, both are marked as
-- possible duplicates. They're never merged.
create function public.save_reading(p_workspace uuid, p_reading uuid, p_ticket uuid, p_result jsonb)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_reading public.cv_readings;
  v_person public.candidates;
  n record;
begin
  perform private.lock_imports(p_workspace);
  select r.* into v_reading from public.cv_readings r
  where r.workspace_id = p_workspace and r.id = p_reading and r.ticket = p_ticket and r.status = 'working'
  for update;
  if not found then
    return 'gone';
  end if;

  select * into n from jsonb_to_record(p_result) as x (
    answer jsonb, provider text, model text, from_scan boolean, notes text[], to_check text[],
    full_name text, email text, phone text, details_from text, current_job text, city text, years_experience numeric,
    education text, education_level text, skills text[], work_history jsonb
  );

  update public.cv_readings r
  set status = 'done', answer = n.answer, provider = n.provider, model = n.model, from_scan = n.from_scan,
      notes = n.notes, to_check = n.to_check, problem = null, finished_at = now(), ticket = null, work_until = null
  where r.workspace_id = p_workspace and r.id = p_reading;
  -- It works, so the next wait is a short one again.
  update public.ai_keys k set held_for = null, held_until = null, held_times = 0
  where k.workspace_id = p_workspace and k.held_times > 0;

  if exists (
    select 1
    from public.cv_readings o
    join public.cv_files theirs on theirs.workspace_id = p_workspace and theirs.id = o.cv_file_id
    join public.cv_files mine on mine.workspace_id = p_workspace and mine.id = v_reading.cv_file_id
    where o.workspace_id = p_workspace and o.candidate_id = v_reading.candidate_id and o.shown
      and theirs.created_at > mine.created_at
  ) then
    return 'older';
  end if;

  update public.cv_readings r set shown = false
  where r.workspace_id = p_workspace and r.candidate_id = v_reading.candidate_id and r.shown;
  update public.cv_readings r set shown = true
  where r.workspace_id = p_workspace and r.id = p_reading;

  select c.* into v_person from public.candidates c
  where c.workspace_id = p_workspace and c.id = v_reading.candidate_id
  for update;

  if n.email is not null and lower(n.email) is distinct from lower(v_person.email) then
    insert into public.possible_duplicates (workspace_id, candidate_id, other_id, reason)
    select p_workspace, least(v_person.id, o.id), greatest(v_person.id, o.id), 'email'
    from public.candidates o
    where o.workspace_id = p_workspace and lower(o.email) = lower(n.email) and o.id <> v_person.id
    on conflict do nothing;
    v_person.shares_email := exists (
      select 1 from public.candidates o
      where o.workspace_id = p_workspace and lower(o.email) = lower(n.email) and o.id <> v_person.id
    );
  end if;

  update public.candidates c
  set full_name = n.full_name,
      email = n.email,
      phone = n.phone,
      details_from = n.details_from,
      shares_email = v_person.shares_email,
      current_job = n.current_job,
      city = n.city,
      years_experience = n.years_experience,
      education = n.education,
      education_level = n.education_level,
      skills = n.skills,
      work_history = n.work_history
  where c.workspace_id = p_workspace and c.id = v_person.id;
  return 'saved';
end;
$$;

-- For "Try again" on CVs that failed three times. An empty p_people is everyone.
create function public.retry_readings(p_workspace uuid, p_people uuid[])
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform private.lock_imports(p_workspace);
  update public.cv_readings r
  set status = 'waiting', attempts = 0, no_answers = 0, problem = null, queued_at = now(), last_tried_at = null, finished_at = null
  where r.workspace_id = p_workspace and r.status = 'failed' and (p_people is null or r.candidate_id = any (p_people));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- "Reading 4 of 20": how many are left, and how many were finished since the
-- oldest of those joined the list.
create function public.reading_progress(p_workspace uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with open as (
    select count(*) as n, min(r.queued_at) as since
    from public.cv_readings r
    where r.workspace_id = p_workspace and r.status in ('waiting', 'working')
  )
  select jsonb_build_object(
    'left', open.n,
    'read', (select count(*) from public.cv_readings r
      where r.workspace_id = p_workspace and r.status = 'done' and r.finished_at >= open.since),
    'failed', (select count(*) from public.cv_readings r
      where r.workspace_id = p_workspace and r.status = 'failed' and r.finished_at >= open.since)
  )
  from open;
$$;

-- ---------------------------------------------------------------------------
-- Only the server's secret key can call any of these
-- ---------------------------------------------------------------------------

revoke all on function public.unsorted_cv_files(uuid, integer) from public, anon, authenticated, service_role;
revoke all on function public.queue_readings(uuid, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.claim_readings(uuid, integer, integer, boolean) from public, anon, authenticated, service_role;
revoke all on function public.release_readings(uuid, uuid, uuid[], text, text, integer, timestamptz)
  from public, anon, authenticated, service_role;
revoke all on function public.save_reading(uuid, uuid, uuid, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.retry_readings(uuid, uuid[]) from public, anon, authenticated, service_role;
revoke all on function public.reading_progress(uuid) from public, anon, authenticated, service_role;

grant execute on function public.unsorted_cv_files(uuid, integer) to service_role;
grant execute on function public.queue_readings(uuid, jsonb) to service_role;
grant execute on function public.claim_readings(uuid, integer, integer, boolean) to service_role;
grant execute on function public.release_readings(uuid, uuid, uuid[], text, text, integer, timestamptz) to service_role;
grant execute on function public.save_reading(uuid, uuid, uuid, jsonb) to service_role;
grant execute on function public.retry_readings(uuid, uuid[]) to service_role;
grant execute on function public.reading_progress(uuid) to service_role;

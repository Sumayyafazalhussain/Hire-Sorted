-- HireSorted: jobs, candidates and how each candidate scores for each job.
--
-- Rows that point at another row (a requirement at its job, an application at
-- its candidate) use foreign keys that include workspace_id. So a row can only
-- ever point at a row in the same workspace, even if someone guesses an id.

-- ---------------------------------------------------------------------------
-- jobs
-- ---------------------------------------------------------------------------

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  -- The short code applicants put in the subject line, such as MERN-01.
  code text not null check (char_length(code) between 1 and 20 and code = upper(code)),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  city text not null check (char_length(btrim(city)) between 1 and 100),
  description text not null check (char_length(description) <= 20000),
  min_years smallint not null check (min_years between 0 and 50),
  max_years smallint not null check (max_years between 0 and 50),
  status text not null default 'open' check (status in ('open', 'closed')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (min_years <= max_years),
  unique (workspace_id, code),
  unique (workspace_id, id)
);

comment on table public.jobs is 'Jobs a workspace is hiring for.';

-- ---------------------------------------------------------------------------
-- job_requirements: each must-have and nice-to-have
-- ---------------------------------------------------------------------------

create table public.job_requirements (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  job_id uuid not null,
  label text not null check (char_length(btrim(label)) between 1 and 200),
  kind text not null check (kind in ('must', 'nice')),
  -- The order they are listed in.
  position smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, job_id) references public.jobs (workspace_id, id) on delete cascade
);

comment on table public.job_requirements is 'The must-haves and nice-to-haves of each job.';

create index job_requirements_job_idx on public.job_requirements (workspace_id, job_id, position);

-- ---------------------------------------------------------------------------
-- candidates: one person, whatever jobs they applied for (All CVs)
-- ---------------------------------------------------------------------------

create table public.candidates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 200),
  email text check (char_length(email) <= 320),
  phone text check (char_length(phone) <= 50),
  -- For example "Sales coordinator at Gulberg Traders".
  current_job text check (char_length(current_job) <= 200),
  city text check (char_length(city) <= 100),
  -- Total years of work, as read from the CV.
  years_experience numeric(4, 1) check (years_experience between 0 and 60),
  education text check (char_length(education) <= 500),
  education_level text check (education_level in ('school', 'bachelor', 'master', 'professional')),
  skills text[] not null default '{}' check (cardinality(skills) <= 50),
  -- At least one CV was a scan or photo, read with text recognition.
  scanned boolean not null default false,
  -- Unused candidates are deleted after the workspace's retention_months.
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id)
);

comment on table public.candidates is 'People who sent a CV. One row per person per workspace.';

-- The same email address is the same person, so they are kept as one.
create unique index candidates_email_idx on public.candidates (workspace_id, lower(email)) where email is not null;
create index candidates_last_active_idx on public.candidates (workspace_id, last_active_at);

-- ---------------------------------------------------------------------------
-- applications: one candidate for one job
-- ---------------------------------------------------------------------------

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  job_id uuid not null,
  candidate_id uuid not null,
  status text not null default 'new'
    check (status in ('new', 'shortlisted', 'pending', 'hired', 'rejected', 'saved')),
  -- Worked out by the app from the requirement results, the same way for everyone.
  score smallint check (score between 0 and 100),
  score_label text check (score_label in ('strong', 'good', 'partial', 'weak')),
  experience_label text check (experience_label in ('below', 'exact', 'above')),
  -- Years of experience that count for this job.
  relevant_years numeric(4, 1) check (relevant_years between 0 and 60),
  notes text not null default '' check (char_length(notes) <= 10000),
  imported_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, job_id, candidate_id),
  foreign key (workspace_id, job_id) references public.jobs (workspace_id, id) on delete cascade,
  foreign key (workspace_id, candidate_id) references public.candidates (workspace_id, id) on delete cascade
);

comment on table public.applications is 'One candidate for one job: status, score and labels.';

create index applications_candidate_idx on public.applications (workspace_id, candidate_id);

-- ---------------------------------------------------------------------------
-- requirement_results: met, partly met or missing, with the proof from the CV
-- ---------------------------------------------------------------------------

create table public.requirement_results (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  application_id uuid not null,
  requirement_id uuid not null,
  result text not null check (result in ('met', 'partly', 'missing')),
  -- The line from the CV that proves it.
  evidence text check (char_length(evidence) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, application_id, requirement_id),
  foreign key (workspace_id, application_id) references public.applications (workspace_id, id) on delete cascade,
  foreign key (workspace_id, requirement_id) references public.job_requirements (workspace_id, id) on delete cascade
);

comment on table public.requirement_results is 'For each application and requirement: met, partly met or missing, and the CV line that proves it.';

create index requirement_results_requirement_idx on public.requirement_results (workspace_id, requirement_id);

-- ---------------------------------------------------------------------------
-- Keep updated_at current, and rows in their workspace
-- ---------------------------------------------------------------------------

create trigger set_updated_at before update on public.jobs
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.job_requirements
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.candidates
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.applications
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.requirement_results
  for each row execute function private.set_updated_at();

create trigger keep_workspace before update on public.jobs
  for each row execute function private.keep_workspace();
create trigger keep_workspace before update on public.job_requirements
  for each row execute function private.keep_workspace();
create trigger keep_workspace before update on public.candidates
  for each row execute function private.keep_workspace();
create trigger keep_workspace before update on public.applications
  for each row execute function private.keep_workspace();
create trigger keep_workspace before update on public.requirement_results
  for each row execute function private.keep_workspace();

-- ---------------------------------------------------------------------------
-- Access: members of a workspace can read and change all of these.
-- ---------------------------------------------------------------------------

alter table public.jobs enable row level security;
alter table public.job_requirements enable row level security;
alter table public.candidates enable row level security;
alter table public.applications enable row level security;
alter table public.requirement_results enable row level security;

revoke all on table public.jobs, public.job_requirements, public.candidates, public.applications,
  public.requirement_results from anon, authenticated, service_role;

grant select, insert, update, delete on table public.jobs, public.job_requirements, public.candidates,
  public.applications, public.requirement_results to authenticated, service_role;

-- jobs
create policy "Members can see their jobs"
  on public.jobs for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));
create policy "Members can add jobs"
  on public.jobs for insert to authenticated
  with check (workspace_id in (select private.my_workspace_ids()));
create policy "Members can change their jobs"
  on public.jobs for update to authenticated
  using (workspace_id in (select private.my_workspace_ids()))
  with check (workspace_id in (select private.my_workspace_ids()));
create policy "Members can delete their jobs"
  on public.jobs for delete to authenticated
  using (workspace_id in (select private.my_workspace_ids()));

-- job_requirements
create policy "Members can see their job requirements"
  on public.job_requirements for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));
create policy "Members can add job requirements"
  on public.job_requirements for insert to authenticated
  with check (workspace_id in (select private.my_workspace_ids()));
create policy "Members can change their job requirements"
  on public.job_requirements for update to authenticated
  using (workspace_id in (select private.my_workspace_ids()))
  with check (workspace_id in (select private.my_workspace_ids()));
create policy "Members can delete their job requirements"
  on public.job_requirements for delete to authenticated
  using (workspace_id in (select private.my_workspace_ids()));

-- candidates
create policy "Members can see their candidates"
  on public.candidates for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));
create policy "Members can add candidates"
  on public.candidates for insert to authenticated
  with check (workspace_id in (select private.my_workspace_ids()));
create policy "Members can change their candidates"
  on public.candidates for update to authenticated
  using (workspace_id in (select private.my_workspace_ids()))
  with check (workspace_id in (select private.my_workspace_ids()));
create policy "Members can delete their candidates"
  on public.candidates for delete to authenticated
  using (workspace_id in (select private.my_workspace_ids()));

-- applications
create policy "Members can see their applications"
  on public.applications for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));
create policy "Members can add applications"
  on public.applications for insert to authenticated
  with check (workspace_id in (select private.my_workspace_ids()));
create policy "Members can change their applications"
  on public.applications for update to authenticated
  using (workspace_id in (select private.my_workspace_ids()))
  with check (workspace_id in (select private.my_workspace_ids()));
create policy "Members can delete their applications"
  on public.applications for delete to authenticated
  using (workspace_id in (select private.my_workspace_ids()));

-- requirement_results
create policy "Members can see their requirement results"
  on public.requirement_results for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));
create policy "Members can add requirement results"
  on public.requirement_results for insert to authenticated
  with check (workspace_id in (select private.my_workspace_ids()));
create policy "Members can change their requirement results"
  on public.requirement_results for update to authenticated
  using (workspace_id in (select private.my_workspace_ids()))
  with check (workspace_id in (select private.my_workspace_ids()));
create policy "Members can delete their requirement results"
  on public.requirement_results for delete to authenticated
  using (workspace_id in (select private.my_workspace_ids()));

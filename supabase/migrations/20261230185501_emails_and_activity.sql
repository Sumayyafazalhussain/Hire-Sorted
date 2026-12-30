-- HireSorted: email templates, emails sent to candidates, the activity log,
-- and creating a workspace.

-- ---------------------------------------------------------------------------
-- email_templates
-- ---------------------------------------------------------------------------

create table public.email_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  kind text not null check (kind in ('shortlisted', 'rejected', 'saved', 'other')),
  subject text not null check (char_length(subject) between 1 and 300),
  body text not null check (char_length(body) between 1 and 20000),
  -- The three that come with every workspace. They can be edited, not deleted.
  built_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id)
);

comment on table public.email_templates is 'Shortlisted, rejected, saved and custom email templates.';

-- One built-in template of each kind per workspace.
create unique index email_templates_built_in_idx on public.email_templates (workspace_id, kind) where built_in;

-- ---------------------------------------------------------------------------
-- sent_emails: what was sent, to whom and when
-- ---------------------------------------------------------------------------

create table public.sent_emails (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  candidate_id uuid not null,
  application_id uuid,
  job_id uuid,
  -- Kept as written, so the email still shows its job after the job is deleted.
  job_title text check (char_length(job_title) <= 200),
  template_id uuid,
  source text not null check (source in ('template', 'ai', 'own')),
  to_name text not null check (char_length(to_name) <= 200),
  to_email text not null check (char_length(to_email) between 3 and 320),
  subject text not null check (char_length(subject) between 1 and 300),
  body text not null check (char_length(body) between 1 and 20000),
  -- Emails go out slowly, with a daily limit. The server moves them on from "queued".
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed')),
  error text check (char_length(error) <= 1000),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  -- Deleting a candidate deletes the emails sent to them. Deleting a job keeps them.
  foreign key (workspace_id, candidate_id) references public.candidates (workspace_id, id) on delete cascade,
  foreign key (workspace_id, application_id) references public.applications (workspace_id, id)
    on delete set null (application_id),
  foreign key (workspace_id, job_id) references public.jobs (workspace_id, id) on delete set null (job_id),
  foreign key (workspace_id, template_id) references public.email_templates (workspace_id, id)
    on delete set null (template_id)
);

comment on table public.sent_emails is 'Emails to candidates: what was sent, to whom and when.';

create index sent_emails_created_idx on public.sent_emails (workspace_id, created_at desc);
create index sent_emails_candidate_idx on public.sent_emails (workspace_id, candidate_id);
create index sent_emails_application_idx on public.sent_emails (workspace_id, application_id);
create index sent_emails_job_idx on public.sent_emails (workspace_id, job_id);
create index sent_emails_template_idx on public.sent_emails (workspace_id, template_id);

-- ---------------------------------------------------------------------------
-- activity_log: who did what and when
-- ---------------------------------------------------------------------------

create table public.activity_log (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  actor_id uuid default auth.uid(),
  -- For example "candidate.viewed", "candidate.deleted" or "email.sent".
  action text not null check (char_length(action) between 1 and 100),
  target_type text check (char_length(target_type) <= 50),
  target_id uuid,
  -- Ids and counts only, never CV text, so deleting a candidate deletes their details.
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now()
);

comment on table public.activity_log is 'Who viewed, imported, emailed, changed or deleted what, and when.';

create index activity_log_created_idx on public.activity_log (workspace_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Keep updated_at current, and rows in their workspace
-- ---------------------------------------------------------------------------

create trigger set_updated_at before update on public.email_templates
  for each row execute function private.set_updated_at();

create trigger keep_workspace before update on public.email_templates
  for each row execute function private.keep_workspace();
create trigger keep_workspace before update on public.sent_emails
  for each row execute function private.keep_workspace();
create trigger keep_workspace before update on public.activity_log
  for each row execute function private.keep_workspace();

-- ---------------------------------------------------------------------------
-- Access
-- ---------------------------------------------------------------------------

alter table public.email_templates enable row level security;
alter table public.sent_emails enable row level security;
alter table public.activity_log enable row level security;

revoke all on table public.email_templates, public.sent_emails, public.activity_log
  from anon, authenticated, service_role;

grant select, insert, update, delete on table public.email_templates, public.sent_emails,
  public.activity_log to service_role;

-- email_templates: people can add, edit and delete templates, but not delete
-- the built-in ones or make a template built-in.
grant select, delete on table public.email_templates to authenticated;
grant insert (workspace_id, name, kind, subject, body) on table public.email_templates to authenticated;
grant update (name, kind, subject, body) on table public.email_templates to authenticated;

create policy "Members can see their templates"
  on public.email_templates for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));
create policy "Members can add templates"
  on public.email_templates for insert to authenticated
  with check (workspace_id in (select private.my_workspace_ids()));
create policy "Members can edit their templates"
  on public.email_templates for update to authenticated
  using (workspace_id in (select private.my_workspace_ids()))
  with check (workspace_id in (select private.my_workspace_ids()));
create policy "Members can delete their own templates"
  on public.email_templates for delete to authenticated
  using (workspace_id in (select private.my_workspace_ids()) and not built_in);

-- sent_emails: people can see sent emails and queue new ones. A queued email
-- can be taken back (Undo) until the server starts sending it. Nothing that
-- was sent can be changed.
grant select, delete on table public.sent_emails to authenticated;
grant insert (workspace_id, candidate_id, application_id, job_id, job_title, template_id, source,
  to_name, to_email, subject, body) on table public.sent_emails to authenticated;

create policy "Members can see their sent emails"
  on public.sent_emails for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));
create policy "Members can queue emails"
  on public.sent_emails for insert to authenticated
  with check (workspace_id in (select private.my_workspace_ids()));
create policy "Members can take back emails that haven't gone yet"
  on public.sent_emails for delete to authenticated
  using (workspace_id in (select private.my_workspace_ids()) and status = 'queued');

-- activity_log: people add entries as themselves. Only admins can read it.
-- Nobody can change or delete an entry.
grant select on table public.activity_log to authenticated;
grant insert (workspace_id, action, target_type, target_id, details) on table public.activity_log to authenticated;

create policy "Admins can read the activity log"
  on public.activity_log for select to authenticated
  using (workspace_id in (select private.my_admin_workspace_ids()));
create policy "Members can add to the activity log as themselves"
  on public.activity_log for insert to authenticated
  with check (
    workspace_id in (select private.my_workspace_ids())
    and actor_id = (select auth.uid())
  );

-- ---------------------------------------------------------------------------
-- Creating a workspace
--
-- The setup page calls public.create_workspace(). It makes the workspace,
-- adds the person as its admin and adds the three built-in templates. The work
-- is done in the private schema, because it needs to add the first member.
-- ---------------------------------------------------------------------------

create function private.create_workspace(
  p_name text,
  p_industry text,
  p_size text,
  p_country text,
  p_full_name text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_workspace uuid;
begin
  if v_user is null then
    raise exception 'Sign in to create a workspace.' using errcode = '42501';
  end if;

  insert into public.workspaces (name, industry, size, country, created_by)
  values (btrim(p_name), btrim(p_industry), btrim(p_size), btrim(p_country), v_user)
  returning id into v_workspace;

  insert into public.members (workspace_id, user_id, role, full_name)
  values (v_workspace, v_user, 'admin', btrim(p_full_name));

  insert into public.email_templates (workspace_id, name, kind, subject, body, built_in)
  values
    (
      v_workspace, 'Invite to interview', 'shortlisted', 'Interview for {job_title} at {company}',
      E'Dear {first_name},\n\nThank you for applying for the {job_title} role at {company}. We enjoyed reading your CV and would like to invite you to an interview.\n\nPlease reply to this email with two or three times that suit you next week, and we will confirm one.\n\nKind regards,\n{your_name}\n{company}',
      true
    ),
    (
      v_workspace, 'Not going ahead', 'rejected', 'Your application for {job_title}',
      E'Dear {first_name},\n\nThank you for your interest in the {job_title} role at {company}, and for the time you took to apply.\n\nAfter reviewing all applications, we have decided not to take your application further for this role. This was a difficult decision, as we received many strong CVs.\n\nWe wish you every success in your search.\n\nKind regards,\n{your_name}\n{company}',
      true
    ),
    (
      v_workspace, 'Saved for a future role', 'saved', 'Keeping your CV on file at {company}',
      E'Dear {first_name},\n\nThank you for applying for the {job_title} role. We are not moving ahead with your application for this position, but we were impressed by your experience and would like to keep your CV on file.\n\nWe will contact you if a suitable role opens up. If you would rather we did not keep your details, reply to this email and we will delete them.\n\nKind regards,\n{your_name}\n{company}',
      true
    );

  return v_workspace;
end;
$$;

revoke all on function private.create_workspace(text, text, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function private.create_workspace(text, text, text, text, text) to authenticated;

create function public.create_workspace(
  name text,
  industry text,
  size text,
  country text,
  full_name text
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.create_workspace(name, industry, size, country, full_name);
$$;

revoke all on function public.create_workspace(text, text, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.create_workspace(text, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- One workspace per person
--
-- A double click on "Skip for now", or the same call sent twice, must not make
-- a second workspace. Each person can create one workspace. Calling
-- create_workspace again gives back the workspace they already have,
-- unchanged. The earlier migrations stay as they were.
-- ---------------------------------------------------------------------------

-- The database itself refuses a second workspace from the same person, even
-- when two calls arrive at the same moment. Deleting the workspace frees the
-- place, so they can start again.
create unique index workspaces_created_by_key on public.workspaces (created_by);

comment on index public.workspaces_created_by_key is
  'Each person can create one workspace. Two calls at once still make only one.';

create or replace function private.create_workspace(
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

  -- Already in a workspace: give that one back, unchanged.
  select m.workspace_id into v_workspace
  from public.members m
  where m.user_id = v_user
  order by m.created_at
  limit 1;

  if v_workspace is not null then
    return v_workspace;
  end if;

  -- If another call from the same person got here first, this one waits for
  -- it to finish, adds nothing and returns that workspace instead.
  insert into public.workspaces (name, industry, size, country, created_by)
  values (btrim(p_name), btrim(p_industry), btrim(p_size), btrim(p_country), v_user)
  on conflict (created_by) do nothing
  returning id into v_workspace;

  if v_workspace is null then
    select w.id into v_workspace
    from public.workspaces w
    where w.created_by = v_user;

    return v_workspace;
  end if;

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

comment on function private.create_workspace(text, text, text, text, text) is
  'Makes the workspace, its admin and the built-in templates. A repeat call returns the existing workspace.';

-- Same rights as before: only signed-in people, through public.create_workspace().
revoke all on function private.create_workspace(text, text, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function private.create_workspace(text, text, text, text, text) to authenticated;

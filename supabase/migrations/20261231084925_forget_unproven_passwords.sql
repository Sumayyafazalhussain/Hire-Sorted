-- ---------------------------------------------------------------------------
-- Only a password chosen after the email is confirmed may work
--
-- Anyone can sign up with someone else's email. Supabase keeps the first
-- password it was given, so once the real owner typed the code, the
-- stranger's password would work on the owner's account.
--
-- This rule erases any earlier password in the same step that confirms the
-- email. From then on no password works until the owner's is saved, even if
-- saving it fails the first time, or someone calls Supabase directly.
--
-- Accounts that are already confirmed are not affected. An account added by
-- hand in the Supabase dashboard starts without a password too: its owner
-- uses "Forgot password?" to choose one.
-- ---------------------------------------------------------------------------

create function private.forget_unproven_password()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.encrypted_password := null;
  return new;
end;
$$;

comment on function private.forget_unproven_password() is
  'Erases a password that was set before the email was confirmed.';

revoke all on function private.forget_unproven_password() from public, anon, authenticated, service_role;

create trigger forget_unproven_password
  before update on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function private.forget_unproven_password();

-- ---------------------------------------------------------------------------
-- Has the signed-in person chosen a password yet?
--
-- The app asks this before workspace setup, so nobody goes on without one.
-- It answers only about the person asking, and only yes or no.
-- ---------------------------------------------------------------------------

create function private.has_password()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = (select auth.uid())
      and coalesce(u.encrypted_password, '') <> ''
  );
$$;

revoke all on function private.has_password() from public, anon, authenticated, service_role;
grant execute on function private.has_password() to authenticated;

create function public.has_password()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select private.has_password();
$$;

comment on function public.has_password() is
  'Whether the signed-in person has chosen a password. Answers only for themselves.';

revoke all on function public.has_password() from public, anon, authenticated, service_role;
grant execute on function public.has_password() to authenticated;

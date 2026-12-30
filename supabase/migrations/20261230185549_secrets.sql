-- HireSorted: the inbox password and the AI key.
--
-- Both are encrypted with Supabase Vault. The encryption key is kept by
-- Supabase outside the database, so even a copy of the database can't be read.
--
-- How the browser is kept out:
--   * The secrets live in Vault and in private.secrets, which the Data API
--     doesn't expose and signed-in people have no access to.
--   * The tables people can read (email_connections, ai_keys) hold no secret,
--     only the inbox address, and the key's start and last 4 characters.
--   * Saving goes through connect_inbox(), change_inbox_password() and
--     save_ai_key(). They store a new value but never return one.
--   * Reading goes through read_inbox_password() and read_ai_key(), which only
--     the server's secret key can call. That key is never sent to the browser.

-- ---------------------------------------------------------------------------
-- private.secrets: which Vault secret belongs to which workspace
-- ---------------------------------------------------------------------------

create table private.secrets (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind text not null check (kind in ('inbox_password', 'ai_key')),
  vault_secret_id uuid not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, kind)
);

comment on table private.secrets is 'Links each workspace to its encrypted inbox password and AI key in Vault.';

-- No rules let anyone in: only the functions below, which run as the owner, use it.
alter table private.secrets enable row level security;
revoke all on table private.secrets from public, anon, authenticated, service_role;

create trigger set_updated_at before update on private.secrets
  for each row execute function private.set_updated_at();

-- Removing a link also deletes the encrypted value from Vault.
create function private.forget_vault_secret()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from vault.secrets where id = old.vault_secret_id;
  return old;
end;
$$;

revoke all on function private.forget_vault_secret() from public, anon, authenticated, service_role;

create trigger forget_vault_secret
  after delete on private.secrets
  for each row execute function private.forget_vault_secret();

-- ---------------------------------------------------------------------------
-- ai_keys: which AI company the workspace uses. The key itself is in Vault.
-- ---------------------------------------------------------------------------

create table public.ai_keys (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  provider text not null check (provider in ('openai', 'anthropic', 'google')),
  -- Shown as, for example, "sk-ant-••••x7Qa".
  key_start text not null check (key_start in ('sk-', 'sk-ant-', 'AIza', 'AQ.')),
  key_last4 text not null check (char_length(key_last4) = 4),
  added_by uuid default auth.uid(),
  added_at timestamptz not null default now()
);

comment on table public.ai_keys is 'The AI company each workspace uses, and how its key starts and ends. The key itself is encrypted in Vault.';

create trigger keep_workspace before update on public.ai_keys
  for each row execute function private.keep_workspace();

alter table public.ai_keys enable row level security;
revoke all on table public.ai_keys from anon, authenticated, service_role;

-- Everyone in the workspace can see which company is used (the app shows
-- notices when there is no key). Only admins can remove the key. Saving goes
-- through public.save_ai_key().
grant select, delete on table public.ai_keys to authenticated;
grant select, insert, update, delete on table public.ai_keys to service_role;

create policy "Members can see which AI company is used"
  on public.ai_keys for select to authenticated
  using (workspace_id in (select private.my_workspace_ids()));
create policy "Admins can remove the AI key"
  on public.ai_keys for delete to authenticated
  using (workspace_id in (select private.my_admin_workspace_ids()));

-- ---------------------------------------------------------------------------
-- Disconnecting the inbox or removing the AI key deletes the secret too.
-- So does deleting the workspace.
-- ---------------------------------------------------------------------------

create function private.forget_workspace_secret()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.secrets
  where workspace_id = old.workspace_id
    and kind = tg_argv[0];
  return old;
end;
$$;

revoke all on function private.forget_workspace_secret() from public, anon, authenticated, service_role;

create trigger forget_inbox_password
  after delete on public.email_connections
  for each row execute function private.forget_workspace_secret('inbox_password');

create trigger forget_ai_key
  after delete on public.ai_keys
  for each row execute function private.forget_workspace_secret('ai_key');

-- ---------------------------------------------------------------------------
-- Storing a secret (used only by the functions below)
-- ---------------------------------------------------------------------------

create function private.store_secret(p_workspace_id uuid, p_kind text, p_value text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret uuid;
begin
  select s.vault_secret_id into v_secret
  from private.secrets s
  where s.workspace_id = p_workspace_id
    and s.kind = p_kind;

  if v_secret is null then
    v_secret := vault.create_secret(
      p_value,
      null,
      format('HireSorted %s for workspace %s', p_kind, p_workspace_id)
    );
    insert into private.secrets (workspace_id, kind, vault_secret_id)
    values (p_workspace_id, p_kind, v_secret);
  else
    perform vault.update_secret(v_secret, p_value);
    update private.secrets
    set updated_at = now()
    where workspace_id = p_workspace_id
      and kind = p_kind;
  end if;
end;
$$;

-- Nobody can call this directly. It checks no permissions itself.
revoke all on function private.store_secret(uuid, text, text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Connecting the inbox (admins)
-- ---------------------------------------------------------------------------

create function private.connect_inbox(
  p_workspace_id uuid,
  p_email text,
  p_imap_host text,
  p_imap_port integer,
  p_password text,
  p_smtp_host text,
  p_smtp_port integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_imap_host text := lower(btrim(p_imap_host));
  v_smtp_host text;
begin
  if p_workspace_id is null or p_workspace_id not in (select private.my_admin_workspace_ids()) then
    raise exception 'Only an admin of this workspace can connect its inbox.' using errcode = '42501';
  end if;
  if p_password is null or char_length(p_password) not between 1 and 200 then
    raise exception 'Enter the app password for this inbox.' using errcode = '22023';
  end if;

  -- Gmail and most providers send from smtp.<the same address> as imap.<...>.
  v_smtp_host := coalesce(nullif(lower(btrim(p_smtp_host)), ''), regexp_replace(v_imap_host, '^imap\.', 'smtp.'));

  insert into public.email_connections as c
    (workspace_id, email, imap_host, imap_port, smtp_host, smtp_port, connected_by, connected_at)
  values (
    p_workspace_id,
    lower(btrim(p_email)),
    v_imap_host,
    coalesce(p_imap_port, 993),
    v_smtp_host,
    coalesce(p_smtp_port, 465),
    (select auth.uid()),
    now()
  )
  on conflict (workspace_id) do update set
    email = excluded.email,
    imap_host = excluded.imap_host,
    imap_port = excluded.imap_port,
    smtp_host = excluded.smtp_host,
    smtp_port = excluded.smtp_port,
    -- A different inbox starts with Trash off again.
    mailbox_delete = c.mailbox_delete and c.email = excluded.email,
    connected_by = excluded.connected_by,
    connected_at = excluded.connected_at,
    last_checked_at = null,
    last_error = null;

  perform private.store_secret(p_workspace_id, 'inbox_password', p_password);
end;
$$;

create function private.change_inbox_password(p_workspace_id uuid, p_password text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_workspace_id is null or p_workspace_id not in (select private.my_admin_workspace_ids()) then
    raise exception 'Only an admin of this workspace can change the inbox password.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.email_connections c where c.workspace_id = p_workspace_id) then
    raise exception 'Connect the inbox first.' using errcode = '22023';
  end if;
  if p_password is null or char_length(p_password) not between 1 and 200 then
    raise exception 'Enter the new app password.' using errcode = '22023';
  end if;

  update public.email_connections
  set last_checked_at = null,
      last_error = null
  where workspace_id = p_workspace_id;

  perform private.store_secret(p_workspace_id, 'inbox_password', p_password);
end;
$$;

-- ---------------------------------------------------------------------------
-- Saving the AI key (admins)
-- ---------------------------------------------------------------------------

create function private.save_ai_key(p_workspace_id uuid, p_provider text, p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text := btrim(p_key);
  v_start text;
begin
  if p_workspace_id is null or p_workspace_id not in (select private.my_admin_workspace_ids()) then
    raise exception 'Only an admin of this workspace can change the AI key.' using errcode = '42501';
  end if;
  if v_key is null or char_length(v_key) not between 20 and 300 or v_key ~ '\s' then
    raise exception 'This doesn''t look like a whole API key. Check that you copied all of it.' using errcode = '22023';
  end if;
  if v_key like 'sk-ant-admin%' then
    raise exception 'This is an Admin key. Create a normal API key in the Claude Console instead.' using errcode = '22023';
  end if;

  -- Older Google keys start with "AIza", newer ones with "AQ.".
  v_start := case
    when p_provider = 'anthropic' and v_key like 'sk-ant-%' then 'sk-ant-'
    when p_provider = 'openai' and v_key like 'sk-%' and v_key not like 'sk-ant-%' then 'sk-'
    when p_provider = 'google' and v_key like 'AIza%' then 'AIza'
    when p_provider = 'google' and v_key like 'AQ.%' then 'AQ.'
  end;
  if v_start is null then
    raise exception 'This key doesn''t match the AI company you chose.' using errcode = '22023';
  end if;

  insert into public.ai_keys as k (workspace_id, provider, key_start, key_last4, added_by, added_at)
  values (p_workspace_id, p_provider, v_start, right(v_key, 4), (select auth.uid()), now())
  on conflict (workspace_id) do update set
    provider = excluded.provider,
    key_start = excluded.key_start,
    key_last4 = excluded.key_last4,
    added_by = excluded.added_by,
    added_at = excluded.added_at;

  perform private.store_secret(p_workspace_id, 'ai_key', v_key);
end;
$$;

-- ---------------------------------------------------------------------------
-- Reading a secret: only for the server's secret key, never for people.
-- ---------------------------------------------------------------------------

create function private.read_secret(p_workspace_id uuid, p_kind text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select d.decrypted_secret
  from private.secrets s
  join vault.decrypted_secrets d on d.id = s.vault_secret_id
  where s.workspace_id = p_workspace_id
    and s.kind = p_kind;
$$;

revoke all on function private.connect_inbox(uuid, text, text, integer, text, text, integer)
  from public, anon, authenticated, service_role;
revoke all on function private.change_inbox_password(uuid, text) from public, anon, authenticated, service_role;
revoke all on function private.save_ai_key(uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function private.read_secret(uuid, text) from public, anon, authenticated, service_role;

grant execute on function private.connect_inbox(uuid, text, text, integer, text, text, integer) to authenticated;
grant execute on function private.change_inbox_password(uuid, text) to authenticated;
grant execute on function private.save_ai_key(uuid, text, text) to authenticated;
grant execute on function private.read_secret(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- What the app calls
-- ---------------------------------------------------------------------------

create function public.connect_inbox(
  workspace_id uuid,
  email text,
  imap_host text,
  imap_port integer,
  password text,
  smtp_host text default null,
  smtp_port integer default null
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.connect_inbox(workspace_id, email, imap_host, imap_port, password, smtp_host, smtp_port);
$$;

create function public.change_inbox_password(workspace_id uuid, password text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.change_inbox_password(workspace_id, password);
$$;

create function public.save_ai_key(workspace_id uuid, provider text, key text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.save_ai_key(workspace_id, provider, key);
$$;

create function public.read_inbox_password(workspace_id uuid)
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select private.read_secret(workspace_id, 'inbox_password');
$$;

create function public.read_ai_key(workspace_id uuid)
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select private.read_secret(workspace_id, 'ai_key');
$$;

revoke all on function public.connect_inbox(uuid, text, text, integer, text, text, integer)
  from public, anon, authenticated, service_role;
revoke all on function public.change_inbox_password(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.save_ai_key(uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function public.read_inbox_password(uuid) from public, anon, authenticated, service_role;
revoke all on function public.read_ai_key(uuid) from public, anon, authenticated, service_role;

grant execute on function public.connect_inbox(uuid, text, text, integer, text, text, integer) to authenticated;
grant execute on function public.change_inbox_password(uuid, text) to authenticated;
grant execute on function public.save_ai_key(uuid, text, text) to authenticated;
grant execute on function public.read_inbox_password(uuid) to service_role;
grant execute on function public.read_ai_key(uuid) to service_role;

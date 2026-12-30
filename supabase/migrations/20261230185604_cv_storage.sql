-- HireSorted: private storage for CV files.
--
-- Files are kept in the "cv-files" bucket. It isn't public: a file can only be
-- opened by a member of its workspace, through a link that expires after a
-- few minutes.
--
-- Every file's path starts with its workspace's id, for example
--   <workspace id>/<candidate id>/<file id>.pdf
-- and the rules below check that first folder against the person's workspaces.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cv-files',
  'cv-files',
  false,
  -- 10 MB, the same limit as the upload window.
  10485760,
  -- PDF, Word and image files, the same as the upload window.
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Members can open (and make expiring links for) their workspace's CV files.
create policy "Members can read their workspace's CV files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'cv-files'
    and (storage.foldername(name))[1] in (select ws::text from private.my_workspace_ids() as ids (ws))
  );

-- Members can upload CV files into their own workspace's folder only.
create policy "Members can upload CV files to their workspace"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'cv-files'
    and (storage.foldername(name))[1] in (select ws::text from private.my_workspace_ids() as ids (ws))
  );

-- Members can delete their workspace's CV files, for example with a candidate.
create policy "Members can delete their workspace's CV files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'cv-files'
    and (storage.foldername(name))[1] in (select ws::text from private.my_workspace_ids() as ids (ws))
  );

-- There is no rule for changing a file: a CV is never replaced, only added or
-- deleted.

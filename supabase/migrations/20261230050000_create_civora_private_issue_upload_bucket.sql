-- Provision a private local/hosted bucket for incoming issue evidence.
-- Storage object access remains denied until Phase 3.2 adds the signed upload
-- and sanitization flow with narrowly scoped policies.
insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'civora-issue-quarantine',
  'civora-issue-quarantine',
  false,
  20971520,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

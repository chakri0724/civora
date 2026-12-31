create table public.issue_photos (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues (id) on delete cascade,
  storage_path text not null unique,
  mime_type text not null,
  width integer not null,
  height integer not null,
  sha256_hash text not null,
  created_at timestamptz not null default now(),
  constraint issue_photos_storage_path_not_blank check (
    char_length(btrim(storage_path)) > 0
  ),
  constraint issue_photos_mime_type_valid check (
    mime_type in ('image/jpeg', 'image/png', 'image/webp')
  ),
  constraint issue_photos_dimensions_positive check (width > 0 and height > 0),
  constraint issue_photos_sha256_valid check (sha256_hash ~ '^[0-9a-f]{64}$'),
  constraint issue_photos_issue_hash_unique unique (issue_id, sha256_hash)
);

comment on table public.issue_photos is
  'Metadata for issue images stored in Supabase Storage; image bytes are not stored in this table.';
comment on column public.issue_photos.storage_path is
  'Object path in Supabase Storage; never a base64 image payload or public URL.';
comment on column public.issue_photos.sha256_hash is
  'Lowercase hexadecimal SHA-256 digest used to detect duplicate image content.';

create index issue_photos_issue_id_idx on public.issue_photos (issue_id);
alter table public.issue_photos enable row level security;

create table public.issue_votes (
  issue_id uuid not null references public.issues (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint issue_votes_pkey primary key (issue_id, user_id)
);

comment on table public.issue_votes is
  'One community “me too” vote per authenticated user and issue.';

create index issue_votes_user_id_idx on public.issue_votes (user_id);
alter table public.issue_votes enable row level security;

create table public.issue_flags (
  issue_id uuid not null references public.issues (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  reason text not null,
  moderation_status text not null default 'pending',
  created_at timestamptz not null default now(),
  constraint issue_flags_pkey primary key (issue_id, user_id),
  constraint issue_flags_reason_valid check (
    char_length(btrim(reason)) between 3 and 1000
  ),
  constraint issue_flags_moderation_status_valid check (
    moderation_status in ('pending', 'reviewed', 'dismissed', 'actioned')
  )
);

comment on table public.issue_flags is
  'Resident issue reports queued for moderation; flags do not directly alter vote counts.';

create index issue_flags_moderation_queue_idx
  on public.issue_flags (created_at)
  where moderation_status = 'pending';
create index issue_flags_user_id_idx on public.issue_flags (user_id);
alter table public.issue_flags enable row level security;

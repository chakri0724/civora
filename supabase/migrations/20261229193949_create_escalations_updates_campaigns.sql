create table public.escalations (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues (id) on delete restrict,
  from_authority_id uuid not null references public.authorities (id) on delete restrict,
  to_authority_id uuid not null references public.authorities (id) on delete restrict,
  triggered_at timestamptz not null default now(),
  reason text not null,
  constraint escalations_reason_not_blank check (char_length(btrim(reason)) > 0),
  constraint escalations_authorities_differ check (from_authority_id <> to_authority_id)
);

comment on table public.escalations is
  'Append-only ledger of issue authority transitions.';

create index escalations_issue_triggered_idx
  on public.escalations (issue_id, triggered_at desc);
create index escalations_to_authority_idx on public.escalations (to_authority_id);

create function public.prevent_escalation_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'escalations is append-only; % is not allowed', tg_op
    using errcode = '55000';
end;
$$;

create trigger escalations_no_update_or_delete
before update or delete on public.escalations
for each row execute function public.prevent_escalation_mutation();

alter table public.escalations enable row level security;

create table public.issue_updates (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues (id) on delete restrict,
  author_id uuid not null references auth.users (id) on delete restrict,
  note text not null,
  proof_storage_paths text[] not null default '{}',
  created_at timestamptz not null default now(),
  constraint issue_updates_note_valid check (
    char_length(btrim(note)) between 1 and 5000
  ),
  constraint issue_updates_proof_count_valid check (
    cardinality(proof_storage_paths) <= 4
  ),
  constraint issue_updates_proof_paths_valid check (
    array_position(proof_storage_paths, null) is null
    and array_position(proof_storage_paths, '') is null
  )
);

comment on table public.issue_updates is
  'Official notes and optional resolution-proof object paths for an issue.';
comment on column public.issue_updates.proof_storage_paths is
  'Supabase Storage object paths; image bytes are not stored in the database row.';

create index issue_updates_issue_created_idx
  on public.issue_updates (issue_id, created_at desc);
create index issue_updates_author_id_idx on public.issue_updates (author_id);
alter table public.issue_updates enable row level security;

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  area_id uuid not null references public.areas (id) on delete restrict,
  author_id uuid not null references auth.users (id) on delete restrict,
  title text not null,
  body text not null,
  status text not null default 'draft',
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaigns_title_valid check (char_length(btrim(title)) between 1 and 160),
  constraint campaigns_body_valid check (char_length(btrim(body)) between 1 and 10000),
  constraint campaigns_status_valid check (status in ('draft', 'published', 'archived')),
  constraint campaigns_dates_valid check (
    starts_at is null or ends_at is null or ends_at > starts_at
  )
);

comment on table public.campaigns is
  'Area-scoped public campaigns authored by verified authority officers or admins, enforced by RLS policies.';

create index campaigns_area_status_idx on public.campaigns (area_id, status);
create index campaigns_author_id_idx on public.campaigns (author_id);
alter table public.campaigns enable row level security;

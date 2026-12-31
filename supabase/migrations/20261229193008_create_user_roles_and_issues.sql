create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null,
  authority_id uuid references public.authorities (id) on delete restrict,
  ward_id uuid references public.areas (id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint user_roles_role_valid check (
    role in ('resident', 'authority_officer', 'ngo_partner', 'admin')
  ),
  constraint user_roles_assignment_unique
    unique nulls not distinct (user_id, role, authority_id, ward_id)
);

comment on table public.user_roles is
  'Application roles and optional authority or ward scope for authenticated users.';
comment on column public.user_roles.ward_id is
  'Optional area scope, expected to reference an area whose area_type is ward.';

create index user_roles_user_id_idx on public.user_roles (user_id);
create index user_roles_authority_id_idx on public.user_roles (authority_id);
create index user_roles_ward_id_idx on public.user_roles (ward_id);

alter table public.user_roles enable row level security;

create table public.issues (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete restrict,
  area_id uuid references public.areas (id) on delete restrict,
  current_authority_id uuid not null references public.authorities (id) on delete restrict,
  title text not null,
  category text not null,
  description text not null default '',
  location extensions.geometry (Point, 4326),
  declared_sev smallint not null,
  system_sev smallint not null,
  effective_sev smallint not null,
  status text not null default 'open',
  gov_response text,
  filed_at timestamptz not null default now(),
  last_escalated_at timestamptz,
  resolved_at timestamptz,
  constraint issues_title_valid check (
    char_length(btrim(title)) between 1 and 120
  ),
  constraint issues_category_not_blank check (char_length(btrim(category)) > 0),
  constraint issues_description_length check (char_length(description) <= 2000),
  constraint issues_location_valid check (
    location is null or extensions.st_isvalid(location)
  ),
  constraint issues_severity_valid check (
    declared_sev between 1 and 4
    and system_sev between 1 and 4
    and effective_sev between 1 and 4
  ),
  constraint issues_status_valid check (status in ('open', 'escalated', 'resolved')),
  constraint issues_gov_response_valid check (
    gov_response is null or gov_response = 'no_funds'
  )
);

comment on table public.issues is
  'Civic issue reports with severity, location, authority assignment, and response state.';
comment on column public.issues.location is
  'Optional WGS84 point; nullable while the reporting flow does not require precise coordinates.';
comment on column public.issues.area_id is
  'Optional geographic area assignment for jurisdiction and area-level queries.';
comment on column public.issues.gov_response is
  'Optional structured government response code; currently supports no_funds.';

create index issues_reporter_id_idx on public.issues (reporter_id);
create index issues_area_id_idx on public.issues (area_id);
create index issues_current_authority_id_idx on public.issues (current_authority_id);
create index issues_location_gix on public.issues using gist (location);
create index issues_status_filed_at_idx on public.issues (status, filed_at desc);

alter table public.issues enable row level security;

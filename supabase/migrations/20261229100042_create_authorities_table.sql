create table public.authorities (
  id uuid primary key default gen_random_uuid(),
  parent_authority_id uuid references public.authorities (id) on delete restrict,
  area_id uuid not null references public.areas (id) on delete restrict,
  name text not null,
  authority_type text not null,
  code text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint authorities_name_not_blank check (char_length(btrim(name)) > 0),
  constraint authorities_type_not_blank check (char_length(btrim(authority_type)) > 0),
  constraint authorities_code_not_blank check (code is null or char_length(btrim(code)) > 0),
  constraint authorities_not_own_parent check (parent_authority_id is null or parent_authority_id <> id)
);

comment on table public.authorities is
  'Authority instances arranged in a parent-child chain for issue escalation.';
comment on column public.authorities.parent_authority_id is
  'Next authority above this one in the escalation ladder.';
comment on column public.authorities.area_id is
  'Geographic area this authority instance is responsible for.';
comment on column public.authorities.authority_type is
  'Flexible authority level, for example ward_office, municipal, regional, or national.';

create index authorities_parent_authority_id_idx on public.authorities (parent_authority_id);
create index authorities_area_id_idx on public.authorities (area_id);

alter table public.authorities enable row level security;

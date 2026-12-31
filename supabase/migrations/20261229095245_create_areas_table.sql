create table public.areas (
  id uuid primary key default gen_random_uuid(),
  parent_area_id uuid references public.areas (id) on delete restrict,
  name text not null,
  area_type text not null,
  code text,
  boundary extensions.geometry (MultiPolygon, 4326),
  created_at timestamptz not null default now(),
  constraint areas_name_not_blank check (char_length(btrim(name)) > 0),
  constraint areas_type_not_blank check (char_length(btrim(area_type)) > 0),
  constraint areas_code_not_blank check (code is null or char_length(btrim(code)) > 0),
  constraint areas_boundary_valid check (boundary is null or extensions.st_isvalid(boundary))
);

comment on table public.areas is
  'Hierarchical geographic areas used to scope civic issues and authorities.';
comment on column public.areas.area_type is
  'Flexible administrative level, for example neighborhood, ward, municipality, district, province, or country.';
comment on column public.areas.code is
  'Optional area code supplied by the relevant local authority.';
comment on column public.areas.boundary is
  'Optional WGS84 boundary polygon used for geographic assignment and nearby-area queries.';

create index areas_parent_area_id_idx on public.areas (parent_area_id);
create index areas_boundary_gix on public.areas using gist (boundary);

alter table public.areas enable row level security;

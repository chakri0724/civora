-- Fictional hierarchy for local development only. These names and boundaries
-- do not represent real places; the two ward polygons are synthetic examples.
do $$
begin

insert into public.areas (id, parent_area_id, name, area_type, code)
values (
  '10000000-0000-4000-8000-000000000001', null,
  'Example Federation', 'country', 'EX'
)
on conflict (id) do nothing;

insert into public.areas (id, parent_area_id, name, area_type, code)
values (
  '10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
  'North Region', 'region', 'EX-N'
)
on conflict (id) do nothing;

insert into public.areas (id, parent_area_id, name, area_type, code)
values (
  '10000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002',
  'Example Municipality', 'municipality', 'EX-N-01'
)
on conflict (id) do nothing;

insert into public.areas (id, parent_area_id, name, area_type, code)
values (
  '10000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000003',
  'Central District', 'district', 'EX-N-01-C'
)
on conflict (id) do nothing;

insert into public.areas (id, parent_area_id, name, area_type, code, boundary)
values
  (
    '10000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000004',
    'Market Ward', 'ward', 'EX-N-01-C-01',
    extensions.st_geomfromtext(
      'MULTIPOLYGON (((-10 -10, -9.95 -10, -9.95 -9.95, -10 -9.95, -10 -10)))',
      4326
    )
  ),
  (
    '10000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000004',
    'Riverside Ward', 'ward', 'EX-N-01-C-02',
    extensions.st_geomfromtext(
      'MULTIPOLYGON (((-9.95 -10, -9.9 -10, -9.9 -9.95, -9.95 -9.95, -9.95 -10)))',
      4326
    )
  )
on conflict (id) do nothing;

insert into public.authorities (id, parent_authority_id, area_id, name, authority_type, code)
values
  (
    '20000000-0000-4000-8000-000000000001', null,
    '10000000-0000-4000-8000-000000000001',
    'Example National Civic Authority', 'national', 'EX-A-NAT'
  ),
  (
    '20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000002',
    'North Regional Authority', 'regional', 'EX-A-NORTH'
  ),
  (
    '20000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000003',
    'Example Municipal Services', 'municipal', 'EX-A-MUNI'
  ),
  (
    '20000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000004',
    'Central District Office', 'district', 'EX-A-CENTRAL'
  ),
  (
    '20000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000005',
    'Market Ward Office', 'ward_office', 'EX-A-MARKET'
  ),
  (
    '20000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000006',
    'Riverside Ward Office', 'ward_office', 'EX-A-RIVERSIDE'
  )
on conflict (id) do nothing;

-- Local-only sample accounts. These numbers are test fixtures and are enabled
-- by the matching fixed OTP entries in config.jsonc.
insert into auth.users (
  id, aud, role, phone, phone_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  ('30000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', '+12025550101', now(), '{"provider":"phone","providers":["phone"]}', '{"display_name":"Sample Resident One"}', now(), now()),
  ('30000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', '+12025550102', now(), '{"provider":"phone","providers":["phone"]}', '{"display_name":"Sample Resident Two"}', now(), now()),
  ('30000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', '+12025550103', now(), '{"provider":"phone","providers":["phone"]}', '{"display_name":"Sample Ward Officer"}', now(), now()),
  ('30000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', '+12025550104', now(), '{"provider":"phone","providers":["phone"]}', '{"display_name":"Sample NGO Partner"}', now(), now()),
  ('30000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', '+12025550105', now(), '{"provider":"phone","providers":["phone"]}', '{"display_name":"Sample Administrator"}', now(), now())
on conflict (id) do update set
  phone = excluded.phone,
  phone_confirmed_at = excluded.phone_confirmed_at,
  raw_user_meta_data = excluded.raw_user_meta_data,
  updated_at = now();

delete from auth.identities
where provider = 'phone'
  and user_id in (
    '30000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000004',
    '30000000-0000-4000-8000-000000000005'
  );
insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
values
  ('+12025550101', '30000000-0000-4000-8000-000000000001', '{"sub":"30000000-0000-4000-8000-000000000001","phone":"+12025550101"}', 'phone', now(), now()),
  ('+12025550102', '30000000-0000-4000-8000-000000000002', '{"sub":"30000000-0000-4000-8000-000000000002","phone":"+12025550102"}', 'phone', now(), now()),
  ('+12025550103', '30000000-0000-4000-8000-000000000003', '{"sub":"30000000-0000-4000-8000-000000000003","phone":"+12025550103"}', 'phone', now(), now()),
  ('+12025550104', '30000000-0000-4000-8000-000000000004', '{"sub":"30000000-0000-4000-8000-000000000004","phone":"+12025550104"}', 'phone', now(), now()),
  ('+12025550105', '30000000-0000-4000-8000-000000000005', '{"sub":"30000000-0000-4000-8000-000000000005","phone":"+12025550105"}', 'phone', now(), now())
on conflict (provider_id, provider) do nothing;

insert into public.user_roles (user_id, role, authority_id, ward_id)
values
  ('30000000-0000-4000-8000-000000000001', 'resident', null, null),
  ('30000000-0000-4000-8000-000000000002', 'resident', null, null),
  ('30000000-0000-4000-8000-000000000003', 'authority_officer', '20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000005'),
  ('30000000-0000-4000-8000-000000000003', 'authority_officer', '20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000005'),
  ('30000000-0000-4000-8000-000000000003', 'authority_officer', '20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000006'),
  ('30000000-0000-4000-8000-000000000004', 'ngo_partner', null, '10000000-0000-4000-8000-000000000006'),
  ('30000000-0000-4000-8000-000000000005', 'admin', null, null)
on conflict on constraint user_roles_assignment_unique do nothing;

insert into public.issues (
  id, reporter_id, area_id, current_authority_id, title, category, description,
  location, declared_sev, system_sev, effective_sev, status, gov_response,
  filed_at, last_escalated_at, resolved_at
)
values
  (
    '40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000004',
    'Street drain is blocked after rain', 'Drainage / flooding',
    'Water is pooling across the footpath near the market entrance. The report has one sample photo and two resident confirmations.',
    extensions.st_setsrid(extensions.st_makepoint(-9.975, -9.975), 4326), 3, 3, 3, 'escalated', null,
    now() - interval '3 days', now() - interval '1 day', null
  ),
  (
    '40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000005',
    'Crossing light repaired', 'Streetlights',
    'The pedestrian crossing light was out and has now been repaired by the ward team.',
    extensions.st_setsrid(extensions.st_makepoint(-9.98, -9.98), 4326), 2, 2, 2, 'resolved', null,
    now() - interval '12 days', null, now() - interval '7 days'
  ),
  (
    '40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000006',
    'Water supply interrupted on two streets', 'Water supply',
    'Residents on two streets have reported low or no water pressure since yesterday morning.',
    extensions.st_setsrid(extensions.st_makepoint(-9.925, -9.975), 4326), 3, 3, 3, 'open', null,
    now() - interval '1 day', null, null
  )
on conflict (id) do nothing;

insert into public.issue_photos (id, issue_id, storage_path, mime_type, width, height, sha256_hash)
values (
  '50000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
  'seed/40000000-0000-4000-8000-000000000001/sample-drain.jpg',
  'image/jpeg', 1200, 800,
  'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
)
on conflict (id) do nothing;

insert into public.issue_votes (issue_id, user_id, created_at)
values
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', now() - interval '18 hours'),
  ('40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', now() - interval '8 hours')
on conflict (issue_id, user_id) do nothing;

insert into public.issue_flags (issue_id, user_id, reason, moderation_status, created_at)
values (
  '40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001',
  'Please verify the affected streets and duration with the water authority.', 'pending', now() - interval '6 hours'
)
on conflict (issue_id, user_id) do nothing;

insert into public.escalations (id, issue_id, from_authority_id, to_authority_id, triggered_at, reason)
values (
  '60000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000005',
  '20000000-0000-4000-8000-000000000004',
  now() - interval '1 day', 'Credibility threshold met; no recorded ward response before the escalation deadline.'
)
on conflict (id) do nothing;

insert into public.issue_updates (id, issue_id, author_id, note, proof_storage_paths, created_at)
values (
  '70000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000002',
  '30000000-0000-4000-8000-000000000003',
  'Repair completed. The crossing light was tested with the ward maintenance team.',
  '{}', now() - interval '7 days'
)
on conflict (id) do nothing;

insert into public.campaigns (id, area_id, author_id, title, body, status, starts_at, ends_at, created_at, updated_at)
values
  (
    '80000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000005',
    '30000000-0000-4000-8000-000000000003',
    'Market Ward drain clearing schedule',
    'Ward maintenance crews will inspect and clear public drains this week. Residents can report blocked public drains with the nearest street or landmark.',
    'published', now() - interval '2 days', now() + interval '5 days', now() - interval '2 days', now() - interval '2 days'
  ),
  (
    '80000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000006',
    '30000000-0000-4000-8000-000000000003',
    'Riverside water conservation notice',
    'Draft notice: share current water conservation guidance after it has been reviewed by the relevant authority.',
    'draft', now() + interval '3 days', now() + interval '14 days', now(), now()
  )
on conflict (id) do nothing;

end;
$$;

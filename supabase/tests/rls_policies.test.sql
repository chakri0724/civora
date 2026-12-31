begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(22);

insert into auth.users (id, aud, role, phone, phone_confirmed_at)
values
  ('a0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', '+15551230001', now()),
  ('a0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', '+15551230002', now()),
  ('a0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', '+15551230003', now());

insert into public.user_roles (user_id, role, authority_id)
values ('a0000000-0000-4000-8000-000000000002', 'authority_officer', '20000000-0000-4000-8000-000000000005');

insert into public.user_roles (user_id, role)
values ('a0000000-0000-4000-8000-000000000003', 'admin');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select extensions.is(
  (select count(*) from public.user_roles where user_id = auth.uid()),
  1::bigint,
  'phone-confirmed Auth users receive the resident role'
);

select extensions.lives_ok(
  $$select public.file_issue(
    '10000000-0000-4000-8000-000000000005'::uuid,
    'RLS test issue',
    'Roads & potholes',
    'Pothole near the community entrance'
  )$$,
  'verified residents can file through the trusted RPC'
);

select extensions.is(
  (select system_sev from public.issues_public where title = 'RLS test issue'),
  2::smallint,
  'the server computes system severity from category and report text'
);

select extensions.is(
  (select effective_sev from public.issues_public where title = 'RLS test issue'),
  2::smallint,
  'the server computes effective severity instead of accepting a client value'
);

select extensions.is(
  (select current_authority_id from public.issues_public where title = 'RLS test issue'),
  '20000000-0000-4000-8000-000000000005'::uuid,
  'the server assigns the most specific active authority for the area'
);

select extensions.lives_ok(
  $$insert into public.issue_votes (issue_id)
    select id from public.issues_public where title = 'RLS test issue'$$,
  'verified residents can vote on an active issue'
);

select extensions.throws_ok(
  $$insert into public.issue_votes (issue_id)
    select id from public.issues_public where title = 'RLS test issue'$$,
  '23505', null,
  'the composite primary key rejects a second vote'
);

select extensions.lives_ok(
  $$insert into public.issue_flags (issue_id, reason)
    select id, 'This report may be inaccurate'
    from public.issues_public where title = 'RLS test issue'$$,
  'verified residents can submit a moderation flag'
);

select extensions.throws_ok(
  $$insert into public.issue_flags (issue_id, reason)
    select id, 'This report may be inaccurate'
    from public.issues_public where title = 'RLS test issue'$$,
  '23505', null,
  'the composite primary key rejects a second flag'
);

update public.issues set status = 'resolved' where title = 'RLS test issue';

select extensions.is(
  (select status from public.issues_public where title = 'RLS test issue'),
  'open',
  'a resident cannot resolve an issue'
);

update public.issues set gov_response = 'no_funds' where title = 'RLS test issue';
select extensions.is(
  (select gov_response from public.issues_public where title = 'RLS test issue'),
  null::text,
  'a resident cannot mark an issue as no funds'
);

select extensions.throws_ok(
  $$select reporter_id from public.issues limit 1$$,
  '42501', null,
  'reporter identifiers are not selectable through the public table grant'
);

select extensions.throws_ok(
  $$select phone from auth.users where id <> auth.uid() limit 1$$,
  '42501', null,
  'authenticated residents cannot read another user phone number'
);

select extensions.throws_ok(
  $$insert into public.escalations (
      issue_id, from_authority_id, to_authority_id, reason
    )
    select id,
      '20000000-0000-4000-8000-000000000005',
      '20000000-0000-4000-8000-000000000004',
      'resident attempted escalation'
    from public.issues_public where title = 'RLS test issue'$$,
  '42501', null,
  'residents cannot insert escalation ledger rows'
);

set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'anon', true);
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select extensions.throws_ok(
  $$update public.issues set status = 'resolved' where title = 'RLS test issue'$$,
  '42501', null,
  'anonymous users cannot resolve issues'
);

select extensions.throws_ok(
  $$update public.issues set gov_response = 'no_funds' where title = 'RLS test issue'$$,
  '42501', null,
  'anonymous users cannot mark issues as no funds'
);

select extensions.throws_ok(
  $$select public.file_issue(
    '10000000-0000-4000-8000-000000000005'::uuid,
    'Anonymous issue', 'Roads & potholes'
  )$$,
  '42501', null,
  'anonymous users cannot call the issue filing RPC'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000002', true);
select extensions.lives_ok(
  $$update public.issues set status = 'resolved' where title = 'RLS test issue'$$,
  'an officer assigned to the current authority can resolve an issue'
);

select extensions.lives_ok(
  $$insert into public.campaigns (area_id, title, body, status)
    values (
      '10000000-0000-4000-8000-000000000005',
      'Scoped RLS campaign', 'Officer campaign test', 'published'
    )$$,
  'an assigned officer can publish a campaign in their area'
);

select extensions.throws_ok(
  $$insert into public.campaigns (area_id, title, body, status)
    values (
      '10000000-0000-4000-8000-000000000006',
      'Out of scope campaign', 'Should be denied', 'published'
    )$$,
  '42501', null,
  'an officer cannot publish a campaign outside their area'
);

select extensions.lives_ok(
  $$insert into public.issue_updates (issue_id, note)
    select id, 'Official RLS test update'
    from public.issues_public where title = 'RLS test issue'$$,
  'an assigned officer can post an official issue update'
);

select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000003', true);
select extensions.lives_ok(
  $$update public.issue_flags set moderation_status = 'reviewed'$$,
  'an admin can moderate issue flags'
);

select * from extensions.finish();
rollback;

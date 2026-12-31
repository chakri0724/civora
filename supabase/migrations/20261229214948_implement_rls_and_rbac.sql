-- A phone-confirmed account is enrolled as a resident by Auth's user trigger.
-- Scoped staff/admin roles are provisioned only by trusted operators.
alter table public.issues
  add column is_hidden boolean not null default false;

alter table public.issue_votes
  alter column user_id set default auth.uid();

alter table public.issue_flags
  alter column user_id set default auth.uid();

alter table public.issue_updates
  alter column author_id set default auth.uid();

alter table public.campaigns
  alter column author_id set default auth.uid();

create schema if not exists private authorization postgres;
revoke all on schema private from public, anon;
grant usage on schema private to anon, authenticated;

create function private.is_verified_phone()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users as u
    where u.id = (select auth.uid())
      and u.phone_confirmed_at is not null
      and u.deleted_at is null
  );
$$;

create function private.has_app_role(p_role text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_verified_phone()) and exists (
    select 1
    from public.user_roles as ur
    where ur.user_id = (select auth.uid())
      and ur.role = p_role
  );
$$;

create function private.has_authority_assignment(p_authority_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_verified_phone()) and exists (
    select 1
    from public.user_roles as ur
    where ur.user_id = (select auth.uid())
      and ur.role = 'authority_officer'
      and ur.authority_id = p_authority_id
  );
$$;

create function private.can_manage_area(p_area_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.has_app_role('admin')) or exists (
    select 1
    from public.user_roles as ur
    left join public.authorities as authority on authority.id = ur.authority_id
    where ur.user_id = (select auth.uid())
      and ur.role = 'authority_officer'
      and (ur.ward_id = p_area_id or authority.area_id = p_area_id)
      and (select private.is_verified_phone())
  );
$$;

create function private.can_manage_issue(p_issue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.has_app_role('admin')) or exists (
    select 1
    from public.issues as i
    join public.user_roles as ur
      on ur.user_id = (select auth.uid())
     and ur.role = 'authority_officer'
     and ur.authority_id = i.current_authority_id
    where i.id = p_issue_id
      and (select private.is_verified_phone())
  );
$$;

create function private.is_public_issue(p_issue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.issues as i
    where i.id = p_issue_id and i.is_hidden = false
  );
$$;

create function private.can_vote_or_flag(p_issue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.has_app_role('resident')) and exists (
    select 1
    from public.issues as i
    where i.id = p_issue_id
      and i.is_hidden = false
      and i.status in ('open', 'escalated')
      and i.gov_response is null
  );
$$;

create function private.enroll_verified_phone_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.phone_confirmed_at is not null and new.deleted_at is null then
    insert into public.user_roles (user_id, role)
    values (new.id, 'resident')
    on conflict on constraint user_roles_assignment_unique do nothing;
  end if;
  return new;
end;
$$;

create trigger auth_user_enroll_verified_resident
after insert or update of phone_confirmed_at on auth.users
for each row execute function private.enroll_verified_phone_user();

-- Authenticated residents can file only through this RPC. The RPC assigns the
-- reporter/current authority and computes initial system/effective severity.
create function public.file_issue(
  p_area_id uuid,
  p_title text,
  p_category text,
  p_description text default '',
  p_location extensions.geometry (Point, 4326) default null,
  p_declared_sev smallint default 1
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_authority_id uuid;
  v_base_severity smallint;
  v_system_severity smallint;
  v_effective_severity smallint;
  v_text text;
  v_issue_id uuid;
begin
  if (select auth.uid()) is null or not (select private.has_app_role('resident')) then
    raise exception 'A verified resident account is required to file an issue'
      using errcode = '42501';
  end if;

  if p_category not in (
    'Roads & potholes', 'Water supply', 'Sanitation & garbage',
    'Streetlights', 'Drainage / flooding', 'Public safety'
  ) then
    raise exception 'Invalid issue category' using errcode = '22023';
  end if;

  with recursive area_chain (id, depth) as (
    select a.id, 0 from public.areas as a where a.id = p_area_id
    union all
    select parent.id, child.depth + 1
    from area_chain as child
    join public.areas as current_area on current_area.id = child.id
    join public.areas as parent on parent.id = current_area.parent_area_id
    where child.depth < 32
  )
  select authority.id
    into v_authority_id
  from area_chain
  join public.authorities as authority on authority.area_id = area_chain.id
  where authority.is_active
  order by area_chain.depth, authority.created_at, authority.id
  limit 1;

  if v_authority_id is null then
    raise exception 'No active authority is configured for this area'
      using errcode = '22023';
  end if;

  v_base_severity := case p_category
    when 'Public safety' then 3
    when 'Water supply' then 3
    when 'Streetlights' then 1
    else 2
  end;
  v_text := lower(coalesce(p_title, '') || ' ' || coalesce(p_description, ''));
  v_system_severity := least(
    4,
    v_base_severity + case
      when v_text ~ '\m(child|children|school|accident|injury|injuries|death|die|died|dying|collapse|sewage|fire|hospital|elderly|electric|live[[:space:]]+wire|drown|gas[[:space:]]+leak|flood)\M' then 1
      else 0
    end
  );
  v_effective_severity := case
    when p_declared_sev <= v_system_severity then v_system_severity
    else least(p_declared_sev, v_system_severity + 1)
  end;

  insert into public.issues (
    reporter_id, area_id, current_authority_id, title, category, description,
    location, declared_sev, system_sev, effective_sev, status
  ) values (
    (select auth.uid()), p_area_id, v_authority_id, btrim(p_title), p_category,
    coalesce(p_description, ''), p_location, p_declared_sev,
    v_system_severity, v_effective_severity, 'open'
  ) returning id into v_issue_id;

  return v_issue_id;
end;
$$;

create function private.set_issue_resolution_timestamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'resolved' and new.status <> 'resolved' then
    raise exception 'Resolved issues cannot be reopened through this update path'
      using errcode = '55000';
  end if;
  if new.status = 'resolved' and old.status <> 'resolved' then
    new.resolved_at := now();
  end if;
  return new;
end;
$$;

create trigger issues_set_resolution_timestamp
before update of status on public.issues
for each row execute function private.set_issue_resolution_timestamp();

create function private.touch_campaign_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger campaigns_touch_updated_at
before update on public.campaigns
for each row execute function private.touch_campaign_updated_at();

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_verified_phone() to authenticated;
grant execute on function private.has_app_role(text) to authenticated;
grant execute on function private.has_authority_assignment(uuid) to authenticated;
grant execute on function private.can_manage_area(uuid) to authenticated;
grant execute on function private.can_manage_issue(uuid) to authenticated;
grant execute on function private.is_public_issue(uuid) to anon, authenticated;
grant execute on function private.can_vote_or_flag(uuid) to authenticated;
revoke all on function public.file_issue(uuid, text, text, text, extensions.geometry, smallint) from public, anon, authenticated;
grant execute on function public.file_issue(uuid, text, text, text, extensions.geometry, smallint) to authenticated;

-- Default deny at the privilege layer as well as at RLS.
revoke all on public.areas, public.authorities, public.user_roles, public.issues,
  public.issue_photos, public.issue_votes, public.issue_flags, public.escalations,
  public.issue_updates, public.campaigns
from anon, authenticated;

-- Geographic and authority directories are public, read-only reference data.
grant select on public.areas, public.authorities to anon, authenticated;

create policy areas_public_read on public.areas
for select to anon, authenticated using (true);

create policy authorities_public_read on public.authorities
for select to anon, authenticated using (true);

create policy user_roles_read_own_or_admin on public.user_roles
for select to authenticated
using (user_id = (select auth.uid()) or (select private.has_app_role('admin')));

create policy user_roles_self_enroll_resident on public.user_roles
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and role = 'resident'
  and authority_id is null
  and ward_id is null
  and (select private.is_verified_phone())
);

-- A public-safe view omits reporter_id. The base relation grants only the
-- columns needed by this invoker-security view and the RLS policies.
grant select (
  id, area_id, current_authority_id, title, category, description, location,
  declared_sev, system_sev, effective_sev, status, gov_response, filed_at,
  last_escalated_at, resolved_at
) on public.issues to anon, authenticated;

create policy issues_read_visible on public.issues
for select to anon, authenticated using (is_hidden = false);

create policy issues_reporter_read_own on public.issues
for select to authenticated
using (reporter_id = (select auth.uid()) and (select private.is_verified_phone()));

create policy issues_authority_read_assigned on public.issues
for select to authenticated
using ((select private.can_manage_issue(id)));

create policy issues_authority_update on public.issues
for update to authenticated
using ((select private.can_manage_issue(id)))
with check (
  (select private.can_manage_issue(id))
  and (status = 'resolved' or gov_response = 'no_funds')
);

create policy issues_admin_update on public.issues
for update to authenticated
using ((select private.has_app_role('admin')))
with check ((select private.has_app_role('admin')));

grant update (status, gov_response) on public.issues to authenticated;
grant update (is_hidden) on public.issues to authenticated;

create view public.issues_public
with (security_invoker = true)
as
select
  id, area_id, current_authority_id, title, category, description, location,
  declared_sev, system_sev, effective_sev, status, gov_response, filed_at,
  last_escalated_at, resolved_at
from public.issues;
grant select on public.issues_public to anon, authenticated;

-- One vote per verified resident per active issue. user_id is always the JWT
-- subject; callers cannot nominate another account.
grant select on public.issue_votes to authenticated;
grant insert (issue_id) on public.issue_votes to authenticated;
grant delete on public.issue_votes to authenticated;

create policy issue_votes_read_own on public.issue_votes
for select to authenticated
using (user_id = (select auth.uid()) and (select private.has_app_role('resident')));

create policy issue_votes_insert_verified_resident on public.issue_votes
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (select private.can_vote_or_flag(issue_id))
);

create policy issue_votes_delete_own_while_active on public.issue_votes
for delete to authenticated
using (
  user_id = (select auth.uid())
  and (select private.can_vote_or_flag(issue_id))
);

-- Flags are private to their reporter and admins. Residents can only enqueue
-- a pending flag; moderation status is writable by admins only.
grant select on public.issue_flags to authenticated;
grant insert (issue_id, reason) on public.issue_flags to authenticated;
grant update (moderation_status) on public.issue_flags to authenticated;

create policy issue_flags_read_own_or_admin on public.issue_flags
for select to authenticated
using (
  user_id = (select auth.uid())
  or (select private.has_app_role('admin'))
);

create policy issue_flags_insert_verified_resident on public.issue_flags
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and moderation_status = 'pending'
  and (select private.can_vote_or_flag(issue_id))
);

create policy issue_flags_admin_moderate on public.issue_flags
for update to authenticated
using ((select private.has_app_role('admin')))
with check ((select private.has_app_role('admin')));

-- Photo metadata is readable only when its parent issue is public. Inserts are
-- held for the secure media pipeline in Phase 3.2; no client can attest its own
-- MIME, dimensions, or content hash.
grant select on public.issue_photos to anon, authenticated;
create policy issue_photos_read_public_issue on public.issue_photos
for select to anon, authenticated
using ((select private.is_public_issue(issue_id)));

-- Escalations have no client write privileges. The existing mutation trigger
-- also prevents update/delete by privileged SQL clients.
grant select on public.escalations to anon, authenticated;
create policy escalations_read_public_issue on public.escalations
for select to anon, authenticated
using ((select private.is_public_issue(issue_id)));

-- Official updates can be inserted only by an officer assigned to the issue's
-- current authority, or by an admin. Public reads omit author_id.
grant select (id, issue_id, note, proof_storage_paths, created_at)
  on public.issue_updates to anon, authenticated;
grant insert (issue_id, note, proof_storage_paths)
  on public.issue_updates to authenticated;

create policy issue_updates_read_public_issue on public.issue_updates
for select to anon, authenticated
using ((select private.is_public_issue(issue_id)));

create policy issue_updates_insert_assigned_officer on public.issue_updates
for insert to authenticated
with check (
  author_id = (select auth.uid())
  and (select private.can_manage_issue(issue_id))
);

create view public.issue_updates_public
with (security_invoker = true)
as
select id, issue_id, note, proof_storage_paths, created_at
from public.issue_updates;
grant select on public.issue_updates_public to anon, authenticated;

-- Campaign drafts are visible only to their scoped staff; published campaigns
-- are public. Author identity is omitted from the public view.
grant select (id, area_id, title, body, status, starts_at, ends_at, created_at, updated_at)
  on public.campaigns to anon, authenticated;
grant insert (area_id, title, body, status, starts_at, ends_at)
  on public.campaigns to authenticated;
grant update (area_id, title, body, status, starts_at, ends_at)
  on public.campaigns to authenticated;

create policy campaigns_read_published on public.campaigns
for select to anon, authenticated using (status = 'published');

create policy campaigns_staff_read_scoped on public.campaigns
for select to authenticated using ((select private.can_manage_area(area_id)));

create policy campaigns_insert_scoped_staff on public.campaigns
for insert to authenticated
with check (
  author_id = (select auth.uid())
  and (select private.can_manage_area(area_id))
);

create policy campaigns_update_scoped_staff on public.campaigns
for update to authenticated
using (
  author_id = (select auth.uid())
  and (select private.can_manage_area(area_id))
)
with check (
  author_id = (select auth.uid())
  and (select private.can_manage_area(area_id))
);

create view public.campaigns_public
with (security_invoker = true)
as
select id, area_id, title, body, status, starts_at, ends_at, created_at, updated_at
from public.campaigns;
grant select on public.campaigns_public to anon, authenticated;

-- A single view makes the escalation ledger public without exposing a way to
-- mutate it through the Data API.
create view public.escalations_public
with (security_invoker = true)
as
select id, issue_id, from_authority_id, to_authority_id, triggered_at, reason
from public.escalations;
grant select on public.escalations_public to anon, authenticated;

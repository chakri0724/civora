revoke execute on function private.has_authority_assignment(uuid) from authenticated;

create policy campaigns_admin_update on public.campaigns
for update to authenticated
using ((select private.has_app_role('admin')))
with check ((select private.has_app_role('admin')));

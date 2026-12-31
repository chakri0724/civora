-- Expose only aggregate confirmations for visible issues. Individual votes
-- remain private under issue_votes RLS.
create view public.issue_vote_counts
with (security_invoker = false)
as
select i.id as issue_id, count(v.user_id)::integer as vote_count
from public.issues as i
left join public.issue_votes as v on v.issue_id = i.id
where i.is_hidden = false
group by i.id;

revoke all on public.issue_vote_counts from public;
grant select on public.issue_vote_counts to anon, authenticated;

comment on view public.issue_vote_counts is
  'Public aggregate me-too counts for visible issues; does not expose voter identities.';

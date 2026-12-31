import { NextResponse } from "next/server";
import { CreateIssueRequestSchema } from "@/domain/schemas";
import {
  databaseErrorResponse,
  getAuthenticatedSupabase,
  readJson,
  validationResponse,
} from "@/lib/supabase/route";
import { createClient, hasSupabaseConfig } from "@/lib/supabase/server";

export async function GET() {
  if (!hasSupabaseConfig()) return NextResponse.json({ configured: false, issues: [] });
  const client = await createClient();
  const [{ data: rows, error }, { data: areas }, { data: authorities }, { data: counts }, { data: votes }, { data: flags }, { data: escalations }] = await Promise.all([
    client.from("issues_public").select("id, area_id, current_authority_id, title, category, description, declared_sev, system_sev, effective_sev, status, gov_response, filed_at, last_escalated_at, resolved_at").order("filed_at", { ascending: false }),
    client.from("areas").select("id, name, parent_area_id"),
    client.from("authorities").select("id, name, parent_authority_id, area_id"),
    client.from("issue_vote_counts").select("issue_id, vote_count"),
    client.from("issue_votes").select("issue_id"),
    client.from("issue_flags").select("issue_id"),
    client.from("escalations_public").select("issue_id, from_authority_id, to_authority_id, triggered_at").order("triggered_at"),
  ]);
  if (error) return NextResponse.json({ error: "Could not load issues." }, { status: 503 });

  const areaById = new Map((areas ?? []).map((area) => [area.id, area]));
  const authorityById = new Map((authorities ?? []).map((authority) => [authority.id, authority]));
  const countByIssue = new Map((counts ?? []).map((count) => [count.issue_id, count.vote_count]));
  const votedIds = new Set((votes ?? []).map((vote) => vote.issue_id));
  const flaggedIds = new Set((flags ?? []).map((flag) => flag.issue_id));
  const escalationsByIssue = new Map<string, typeof escalations>();
  for (const escalation of escalations ?? []) {
    escalationsByIssue.set(escalation.issue_id, [...(escalationsByIssue.get(escalation.issue_id) ?? []), escalation]);
  }
  const issues = (rows ?? []).map((row) => {
    const area = row.area_id ? areaById.get(row.area_id) : undefined;
    const parentArea = area?.parent_area_id ? areaById.get(area.parent_area_id) : undefined;
    const issueEscalations = escalationsByIssue.get(row.id) ?? [];
    const firstAuthorityId = issueEscalations[0]?.from_authority_id ?? row.current_authority_id;
    const authorityPath: string[] = [];
    let currentAuthorityId: string | null = firstAuthorityId;
    while (currentAuthorityId && authorityPath.length < 6) {
      authorityPath.push(currentAuthorityId);
      currentAuthorityId = authorityById.get(currentAuthorityId)?.parent_authority_id ?? null;
    }
    let level = authorityPath.indexOf(row.current_authority_id);
    if (level < 0) level = 0;
    const filed = new Date(row.filed_at).getTime();
    const resolvedMs = row.resolved_at ? new Date(row.resolved_at).getTime() - filed : null;
    return {
      id: row.id,
      title: row.title,
      cat: row.category,
      ward: area?.name ?? "Local area",
      city: parentArea?.name ?? "",
      desc: row.description,
      photos: [],
      declaredSev: row.declared_sev,
      systemSev: row.system_sev,
      effectiveSev: row.effective_sev,
      reporterVerified: true,
      filed,
      level,
      status: row.status,
      metoo: countByIssue.get(row.id) ?? 0,
      hasVoted: votedIds.has(row.id),
      hasFlagged: flaggedIds.has(row.id),
      histDays: null,
      resolvedMs,
      govResponse: row.gov_response,
      fundGoal: 0,
      fundRaised: 0,
      fundPartner: null,
      lastTick: null,
      rungs: Array.from({ length: 6 }, (_, index) => ({
        reachedAt: index === 0 && authorityPath[0] ? filed : (() => {
          const reached = issueEscalations.find((entry) => entry.to_authority_id === authorityPath[index]);
          return reached ? new Date(reached.triggered_at).getTime() : null;
        })(),
        resolvedAt: row.resolved_at && index === level ? new Date(row.resolved_at).getTime() : null,
      })),
    };
  });
  return NextResponse.json({ configured: true, issues });
}

export async function POST(request: Request) {
  const auth = await getAuthenticatedSupabase();
  if ("error" in auth) return auth.error;

  const parsed = CreateIssueRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) return validationResponse(parsed.error.issues);

  const { data: issueId, error } = await auth.client.rpc("file_issue", {
    p_area_id: parsed.data.areaId,
    p_title: parsed.data.title,
    p_category: parsed.data.cat,
    p_description: parsed.data.desc,
    p_location: null,
    p_declared_sev: parsed.data.declaredSev,
  });
  if (error) return databaseErrorResponse(error);

  return NextResponse.json({ id: issueId }, { status: 201 });
}

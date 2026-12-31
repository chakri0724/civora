import { NextResponse } from "next/server";
import { AuthorityActionSchema, DatabaseIssueIdSchema } from "@/domain/schemas";
import {
  databaseErrorResponse,
  getAuthenticatedSupabase,
  readJson,
  validationResponse,
} from "@/lib/supabase/route";

export async function PATCH(request: Request) {
  const auth = await getAuthenticatedSupabase();
  if ("error" in auth) return auth.error;

  const parsed = AuthorityActionSchema.safeParse(await readJson(request));
  if (!parsed.success) return validationResponse(parsed.error.issues);
  const issueId = DatabaseIssueIdSchema.safeParse(parsed.data.issueId);
  if (!issueId.success) {
    return NextResponse.json({ error: "A database issue UUID is required." }, { status: 400 });
  }

  const values = parsed.data.action === "resolve"
    ? { status: "resolved" as const }
    : { gov_response: "no_funds" as const };
  const { data, error } = await auth.client
    .from("issues")
    .update(values)
    .eq("id", issueId.data)
    .select("id")
    .maybeSingle();

  if (error) return databaseErrorResponse(error);
  if (!data) return NextResponse.json({ error: "You are not assigned to this issue's current authority." }, { status: 403 });
  return NextResponse.json({ issueId: data.id, action: parsed.data.action });
}

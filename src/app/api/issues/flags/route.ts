import { NextResponse } from "next/server";
import { DatabaseIssueIdSchema, FlagSchema } from "@/domain/schemas";
import {
  databaseErrorResponse,
  getAuthenticatedSupabase,
  readJson,
  validationResponse,
} from "@/lib/supabase/route";

export async function POST(request: Request) {
  const auth = await getAuthenticatedSupabase();
  if ("error" in auth) return auth.error;

  const parsed = FlagSchema.safeParse(await readJson(request));
  if (!parsed.success) return validationResponse(parsed.error.issues);
  const issueId = DatabaseIssueIdSchema.safeParse(parsed.data.issueId);
  if (!issueId.success) {
    return NextResponse.json({ error: "A database issue UUID is required." }, { status: 400 });
  }

  const { error } = await auth.client
    .from("issue_flags")
    .insert({ issue_id: issueId.data, reason: parsed.data.reason });
  if (error) return databaseErrorResponse(error);
  return NextResponse.json({ flagged: true }, { status: 201 });
}

import { NextResponse } from "next/server";
import { DatabaseIssueIdSchema, VoteSchema } from "@/domain/schemas";
import {
  databaseErrorResponse,
  getAuthenticatedSupabase,
  readJson,
  validationResponse,
} from "@/lib/supabase/route";

export async function POST(request: Request) {
  const auth = await getAuthenticatedSupabase();
  if ("error" in auth) return auth.error;

  const parsed = VoteSchema.safeParse(await readJson(request));
  if (!parsed.success) return validationResponse(parsed.error.issues);
  const issueId = DatabaseIssueIdSchema.safeParse(parsed.data.issueId);
  if (!issueId.success) {
    return NextResponse.json({ error: "A database issue UUID is required." }, { status: 400 });
  }

  const { error } = await auth.client.from("issue_votes").insert({ issue_id: issueId.data });
  if (error) return databaseErrorResponse(error);
  return NextResponse.json({ voted: true }, { status: 201 });
}

import { NextResponse } from "next/server";
import { createClient, hasSupabaseConfig } from "./server";

export async function getAuthenticatedSupabase() {
  if (!hasSupabaseConfig()) {
    return {
      error: NextResponse.json({ error: "Supabase is not configured." }, { status: 503 }),
    } as const;
  }

  const client = await createClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) {
    return {
      error: NextResponse.json({ error: "Sign in with a verified phone number first." }, { status: 401 }),
    } as const;
  }
  if (!user.phone || !user.phone_confirmed_at) {
    return {
      error: NextResponse.json({ error: "A phone-confirmed account is required." }, { status: 403 }),
    } as const;
  }

  return { client, user } as const;
}

export async function readJson(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export function validationResponse(issues: Array<{ path: PropertyKey[]; message: string }>) {
  return NextResponse.json(
    { error: "Invalid request.", issues: issues.map(({ path, message }) => ({ path, message })) },
    { status: 400 }
  );
}

export function databaseErrorResponse(error: { code?: string; message?: string }) {
  if (error.code === "42501") {
    return NextResponse.json({ error: "You are not allowed to perform this action." }, { status: 403 });
  }
  if (error.code === "23505") {
    return NextResponse.json({ error: "This action was already recorded." }, { status: 409 });
  }
  if (error.code === "23503" || error.code === "PGRST116") {
    return NextResponse.json({ error: "The requested record was not found." }, { status: 404 });
  }
  if (error.code === "22023") {
    return NextResponse.json({ error: "The request references an invalid area or issue value." }, { status: 400 });
  }
  return NextResponse.json({ error: "The request could not be saved." }, { status: 500 });
}

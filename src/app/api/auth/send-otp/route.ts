import { NextResponse } from "next/server";
import { createClient, hasSupabaseConfig } from "@/lib/supabase/server";

const E164_PHONE = /^\+[1-9]\d{7,14}$/;

export async function POST(request: Request) {
  if (!hasSupabaseConfig()) {
    return NextResponse.json(
      { error: "Supabase is not configured. Set the values from .env.example in .env.local." },
      { status: 503 }
    );
  }

  let phone: unknown;
  try {
    ({ phone } = await request.json());
  } catch {
    return NextResponse.json({ error: "Enter a valid phone number." }, { status: 400 });
  }
  if (typeof phone !== "string" || !E164_PHONE.test(phone)) {
    return NextResponse.json({ error: "Enter a valid international phone number." }, { status: 400 });
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    phone,
    options: { shouldCreateUser: true },
  });
  if (error) {
    const status = error.status === 429 ? 429 : 400;
    return NextResponse.json(
      { error: status === 429 ? "Please wait before requesting another code." : "Could not send a code. Check the number or SMS configuration." },
      { status }
    );
  }

  return NextResponse.json({ sent: true });
}

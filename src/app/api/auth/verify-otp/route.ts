import { NextResponse } from "next/server";
import { createClient, hasSupabaseConfig } from "@/lib/supabase/server";

const E164_PHONE = /^\+[1-9]\d{7,14}$/;
const OTP = /^\d{6}$/;

export async function POST(request: Request) {
  if (!hasSupabaseConfig()) {
    return NextResponse.json({ error: "Supabase is not configured. Set the values from .env.example in .env.local." }, { status: 503 });
  }

  let phone: unknown;
  let token: unknown;
  try {
    ({ phone, token } = await request.json());
  } catch {
    return NextResponse.json({ error: "Enter the code sent to your phone." }, { status: 400 });
  }
  if (typeof phone !== "string" || !E164_PHONE.test(phone) || typeof token !== "string" || !OTP.test(token)) {
    return NextResponse.json({ error: "Enter a valid phone number and six-digit code." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ phone, token, type: "sms" });
  if (error || !data.user?.phone_confirmed_at) {
    return NextResponse.json({ error: "That code is invalid or expired. Request a new code and try again." }, { status: 400 });
  }

  return NextResponse.json({ verified: true });
}

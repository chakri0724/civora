import { NextResponse } from "next/server";
import { createClient, hasSupabaseConfig } from "@/lib/supabase/server";

export async function GET() {
  if (!hasSupabaseConfig()) return NextResponse.json({ configured: false, areas: [] });
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("areas")
    .select("id, name")
    .eq("area_type", "ward")
    .order("name");
  if (error) return NextResponse.json({ error: "Could not load reporting areas." }, { status: 503 });
  return NextResponse.json({ configured: true, areas: data ?? [] });
}

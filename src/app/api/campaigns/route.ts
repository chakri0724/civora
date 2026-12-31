import { NextResponse } from "next/server";
import { createClient, hasSupabaseConfig } from "@/lib/supabase/server";

function formatWindow(startsAt: string | null, endsAt: string | null, createdAt: string) {
  const format = (value: string) => new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(value));
  if (startsAt && endsAt) return `${format(startsAt)} – ${format(endsAt)}`;
  if (endsAt) return `Active until ${format(endsAt)}`;
  if (startsAt) return `Starts ${format(startsAt)}`;
  return `Posted ${format(createdAt)}`;
}

export async function GET() {
  if (!hasSupabaseConfig()) return NextResponse.json({ configured: false, campaigns: [] });
  const client = await createClient();
  const [{ data: rows, error }, { data: areas }, { data: authorities }] = await Promise.all([
    client.from("campaigns_public").select("id, area_id, title, body, starts_at, ends_at, created_at").order("created_at", { ascending: false }),
    client.from("areas").select("id, name"),
    client.from("authorities").select("area_id, name"),
  ]);
  if (error) return NextResponse.json({ error: "Could not load published campaigns." }, { status: 503 });

  const areaNames = new Map((areas ?? []).map((area) => [area.id, area.name]));
  const authorityNames = new Map((authorities ?? []).map((authority) => [authority.area_id, authority.name]));
  const campaigns = (rows ?? []).map((row) => ({
    id: row.id,
    type: row.ends_at ? "deadline" : "civic",
    authority: authorityNames.get(row.area_id) ?? areaNames.get(row.area_id) ?? "Local authority",
    title: row.title,
    when: formatWindow(row.starts_at, row.ends_at, row.created_at),
    body: row.body,
    cta: { label: "Report an issue", action: "report" },
  }));
  return NextResponse.json({ configured: true, campaigns });
}

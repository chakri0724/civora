import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { Providers } from "./providers";
import { createClient, hasSupabaseConfig } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Civora — Civic Issue Tracker",
  description:
    "Citizen-owned civic accountability. Report issues that escalate up the authority ladder until resolved.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Civora" },
  icons: { icon: "/icons/icon.svg", apple: "/icons/icon-192.png" },
};

export const viewport: Viewport = {
  themeColor: "#2b4a6f",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  let initialUser: import("@/domain/types").User = { verified: false, phone: null };
  if (hasSupabaseConfig()) {
    try {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.phone && user.phone_confirmed_at) {
        const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", user.id);
        initialUser = {
          verified: true,
          phone: user.phone,
          roles: (roles ?? []).map((entry) => entry.role).filter((role): role is "resident" | "authority_officer" | "ngo_partner" | "admin" => ["resident", "authority_officer", "ngo_partner", "admin"].includes(role)),
        };
      }
    } catch {
      // Keep read-only browsing available when the local Supabase service is stopped.
    }
  }

  return (
    <html lang="en">
      <body className="font-sans">
        <Providers initialUser={initialUser}>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}

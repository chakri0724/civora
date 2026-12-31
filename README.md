# Civora

Citizen-owned civic issue tracker. Residents report local problems that **escalate up an authority ladder** (Ward Officer → … → Union Ministry) if they aren't resolved in time, with photo evidence, phone verification, corroboration-driven severity, a public accountability board, a last-resort community-funding fallback, and a government awareness-campaigns feed.

This is a **Next.js (App Router) + TypeScript + Tailwind PWA** prototype. When Supabase is configured, issues, areas, votes, flags, authority actions, and published campaigns use the database through server API routes. Local sample data is loaded by the Supabase seed. Photo uploads and community funding are still prototype-only.

## Run it

```bash
bun install
bun run dev        # http://localhost:3001  (landing page)
```

The default dev and production build scripts use webpack because this restricted environment blocks Turbopack's local IPC port. To try Turbopack in a normal terminal, use `bun run dev:turbo` or `bun run build:turbo`.

Production build / start:

```bash
bun run build
bun run start
```

## Local Supabase

The Supabase CLI and local project config are included in this repo. No hosted Supabase account is needed for local development. Start OrbStack (or another Docker-compatible runtime), then run:

```bash
bun install
bunx supabase start
```

The local API is at `http://127.0.0.1:54321`, the database at `127.0.0.1:54322`, and Supabase Studio at `http://127.0.0.1:54323`. Run `bunx supabase status` to check the services. Its output includes local keys; keep that output private and never commit service-role or secret keys.

Schema changes belong in `supabase/migrations/` so each developer can apply the same changes locally and commit them with the app. Create a migration with `bunx supabase migration new <name>`, then apply migrations locally with `bunx supabase db reset`. That reset also loads the fictional sample area hierarchy and authority ladder in `supabase/seed.sql`. Stop the local services with `bunx supabase stop`.

Open on a phone (same network) or use browser devtools device mode. On a phone you can **Add to Home Screen** to install it as a PWA.

> Note on demo timing: escalation runs at a **sped-up ~14s per rung** (scaled by severity) so you can watch issues climb the ladder live. Production uses **day-based SLAs enforced server-side** — see `src/domain/ladder.ts` (`BASE_RUNG_MS`).

Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_ANON_KEY` to the local anon key from `bunx supabase status`. Restart the Next.js dev server after changing environment variables. Local Auth uses fixed test phones and OTP `123456`; these numbers do not receive SMS. Supabase Auth enforces the configured resend frequency. A per-IP verification-attempt limit is not implemented yet. Real SMS requires configuring a supported provider in hosted Supabase Auth settings and following local SMS regulations.

## Try these

- Home → **Explore nearby issues** to browse the feed, or verify one of the local sample accounts in [supabase/README.md](supabase/README.md) with OTP `123456`.
- **Report** tab (center +): attach a photo, pick severity, file. Unverified users are routed to verification.
- **Feed**: tap a seeded issue for severity, credibility status, and its escalation trail. Sample photo metadata has no corresponding image object in Storage yet.
- **Board**: issue/authority status summary; the resolution median figures are still prototype history.
- **Campaigns**: published database notices; draft campaigns remain hidden by RLS.

## Project structure

```
src/
  domain/              ← Pure TypeScript domain logic, types, and Zod schemas. Portable to client/server.
    ladder.ts          authority ladder + timing/severity constants
    format.ts          fmtAge, fmtINR, median
    severity.ts        systemSeverity, effectiveSeverity, reconciliation, historical medians
    credibility.ts     credibility gate + escalation step (escalateStep)
    schemas.ts         shared Zod input schemas
    time.ts            deterministic initial timestamp
  lib/                 client-side state and prototype fallback data
    seed.ts            fallback issues + campaigns
    store.ts           Zustand store + actions, guarded by shared Zod schemas
    supabase/          server-side Supabase client and route helpers
  components/          ← UI (web). Swap these for RN components when building the native app.
    AppShell, BottomNav, AuthGate, Logo, Pills, Clock,
    IssueCard, EscalationLadder, CredibilitySeverity, FundingPanel, CampaignCard
  app/                 ← Next.js App Router routes
    layout.tsx, providers.tsx, globals.css
    feed/  report/  board/  campaigns/  issue/[id]/
public/
  manifest.webmanifest, sw.js, icons/   ← PWA assets
supabase/
  config.jsonc, migrations/, seed.sql  ← Local config, versioned schema changes, and sample fixtures
```

**Why the `domain/` split matters:** business logic and validation schemas have no React or Next imports, so the client and future server handlers can share them. The domain layer can also be reused by an **Expo / React Native** app.

## PWA

- `public/manifest.webmanifest` — installable metadata, icons, theme color.
- `public/sw.js` — a minimal cache-first service worker for offline shell + installability. Registered in `src/app/providers.tsx`.
- Icons in `public/icons/` (SVG + generated 192/512 PNGs).

Caveats for a real launch: web push is unreliable on iOS, and camera/GPS are clunkier than native. If push notifications / smooth camera+GPS become important for retention, add an Expo native app reusing `domain/`.

## Production roadmap (Supabase)

Remaining production work:

1. **Auth** — Supabase Phone Auth now handles OTP delivery and verification. Configure a production SMS provider (and required country-specific registrations) before launch. Keep phone numbers out of public queries and issue rows.
2. **Database** — core UUID tables, local sample data, RLS/RBAC, and a private quarantine bucket are versioned in `supabase/`.
3. **Escalation & severity server-side** — move `escalateStep` and `effectiveSeverity` behind the DB. Run escalation on a schedule (`pg_cron` / edge function), write each transition to `escalations`, and notify.
4. **Secure media** — implement signed uploads, validation, sanitization, and public delivery as described in Phase 3.2.
5. **Community funding** — do **not** custody money. Integrate a licensed civic-crowdfunding platform / registered NGO for escrow, refunds, tax receipts, and disbursement.
6. **Authority workflows** — add a separate portal for scoped notes, moderation, resolution proof, and campaign publishing.
7. **Public shareable pages** — render issue/board pages with live Open Graph metadata for link previews.

## Notes

- Severity keywords in `src/domain/severity.ts` are a deliberately simple, gameable signal — lean on category defaults + human corroboration; treat any future LLM severity as advisory input to the same reconciliation, never the final word.
- The "median resolution time" figures are seeded illustrations. In production, only show a median once you have enough resolved cases (e.g. 5+).

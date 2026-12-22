# Civora

Citizen-owned civic issue tracker. Residents report local problems that **escalate up an authority ladder** (Ward Officer → … → Union Ministry) if they aren't resolved in time, with photo evidence, phone verification, corroboration-driven severity, a public accountability board, a last-resort community-funding fallback, and a government awareness-campaigns feed.

This is a **Next.js (App Router) + TypeScript + Tailwind PWA** prototype. State is in-memory (seeded); there is no backend yet — see "Production roadmap" for wiring Supabase.

## Run it

```bash
bun install
bun run dev        # http://localhost:3000  (redirects to /feed)
```

Production build / start:

```bash
bun run build
bun run start
```

Open on a phone (same network) or use browser devtools device mode. On a phone you can **Add to Home Screen** to install it as a PWA.

> Note on demo timing: escalation runs at a **sped-up ~14s per rung** (scaled by severity) so you can watch issues climb the ladder live. Production uses **day-based SLAs enforced server-side** — see `src/lib/ladder.ts` (`BASE_RUNG_MS`).

## Try these

- Splash → **Explore without signing in** to browse read-only, or verify a phone number (the OTP is shown on screen — no real SMS).
- **Report** tab (center +): attach a photo, pick severity, file. Unverified users are routed to verification.
- **Feed**: tap any issue for the full detail — photos, severity reconciliation, credibility gate, escalation trail.
- Watch **"Live wire fallen near school gate"** (Critical) escalate faster than others; watch **"Whole road is cursed…"** (unverified, no photo) stay *held* and never reach an authority.
- **"Collapsed footbridge"** demonstrates the **community-funding** flow after an authority pleads "no funds."
- **Board**: resolution rate + "escalated past" per authority, and observed resolution times.
- **Campaigns**: official government notices; some CTAs jump you into filing a report.

## Project structure

```
src/
  lib/                 ← PURE, framework-agnostic TypeScript. Portable to React Native/Expo.
    types.ts           domain types
    ladder.ts          authority ladder + timing/severity constants
    format.ts          fmtAge, fmtINR, median
    severity.ts        systemSeverity, effectiveSeverity, reconciliation, historical medians
    credibility.ts     credibility gate + escalation step (escalateStep)
    seed.ts            seed issues + campaigns
    store.ts           Zustand store + actions (the only lib file that imports a library)
  components/          ← UI (web). Swap these for RN components when building the native app.
    AppShell, BottomNav, AuthGate, Logo, Pills, Clock,
    IssueCard, EscalationLadder, CredibilitySeverity, FundingPanel, CampaignCard
  app/                 ← Next.js App Router routes
    layout.tsx, providers.tsx, globals.css
    feed/  report/  board/  campaigns/  issue/[id]/
public/
  manifest.webmanifest, sw.js, icons/   ← PWA assets
```

**Why the `lib/` split matters:** all business logic (severity, credibility, escalation) is pure TypeScript with no React or Next imports. If you later build an **Expo / React Native** native app, you copy `lib/` over unchanged and only rewrite the UI components.

## PWA

- `public/manifest.webmanifest` — installable metadata, icons, theme color.
- `public/sw.js` — a minimal cache-first service worker for offline shell + installability. Registered in `src/app/providers.tsx`.
- Icons in `public/icons/` (SVG + generated 192/512 PNGs).

Caveats for a real launch: web push is unreliable on iOS, and camera/GPS are clunkier than native. If push notifications / smooth camera+GPS become important for retention, add an Expo native app reusing `lib/`.

## Production roadmap (Supabase)

The prototype fakes the parts that must be real and server-side:

1. **Auth** — replace the demo OTP with real SMS (MSG91 / Twilio / Supabase phone auth). Store phone **hashed**, never shown publicly.
2. **Database** — tables: `issues`, `issue_photos`, `escalations`, `issue_updates`, `issue_votes` (me-too), `authorities` (self-referencing `parent_authority_id` for the ladder), `areas`, `campaigns`. Store photos in Supabase Storage; keep only URLs on the row.
3. **Escalation & severity server-side** — move `escalateStep` and `effectiveSeverity` behind the DB so they can't be bypassed by tampering with client JS. Run escalation on a schedule (`pg_cron` / edge function): find unresolved credible issues past their SLA, bump `current_authority_id`, insert an `escalations` row, notify.
4. **Credibility gate** — enforce server-side: an issue only escalates with a verified reporter + ≥1 photo + ≥ N confirmations.
5. **Community funding** — do **not** custody money. Integrate a licensed civic-crowdfunding platform / registered NGO for escrow, refunds, tax receipts, and disbursement. This app only shows the campaign and public proof.
6. **Government campaigns** — posted via a separate authority-facing admin by *verified* government accounts; scoped by ward/city.
7. **Public shareable pages** — render issue/board pages server-side for SEO and good link previews (e.g. "this issue has been unresolved 40 days").

## Notes

- Severity keywords in `severity.ts` are a deliberately simple, gameable signal — lean on category defaults + human corroboration; treat any future LLM severity as advisory input to the same reconciliation, never the final word.
- The "median resolution time" figures are seeded illustrations. In production, only show a median once you have enough resolved cases (e.g. 5+).
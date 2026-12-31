# Civora — Step-by-Step Security & Architecture Roadmap

> [!IMPORTANT]
> Civora is currently a **client-side prototype** (Next.js 16 + React 19 + Tailwind + Zustand, in-memory state only). You do **not** need to build everything at once—follow the phases below in order so every step lands safely, keeps the app runnable, and unblocks the next phase.

## Phase Dependency Overview

```mermaid
flowchart LR
    P0["Phase 0: Immediate Hygiene (Day 1)"]
    P1["Phase 1: Prototype Hardening (Days 2-3)"]
    P2["Phase 2: Backend, Auth & RLS (Weeks 1-2)"]
    P3["Phase 3: Server Escalations & Media (Weeks 3-4)"]
    P4["Phase 4: Admin Portal & Compliance (Weeks 5-6)"]
    P5["Phase 5: Native Mobile & Intake (Post-MVP)"]
    P0 --> P1 --> P2 --> P3 --> P4 --> P5
```

| Phase | Goal | Risk Reduced | Effort | Blocks Launch? |
|---|---|---|---|---|
| **Phase 0** | Dependency patches, headers, `.gitignore`, safe SW | High (CVEs, secret leaks, stale/cached API data) | ~2–4 hrs | Yes |
| **Phase 1** | Logic guards, upload caps, hydration & UX fixes | Medium (abuse demos, tab crashes, false severity) | ~1–2 days | Yes (even for public demo) |
| **Phase 2** | Real OTP auth, Postgres/PostGIS, UUIDs, RLS/RBAC | Critical (fake auth, Sybil voting, unauthorized actions) | ~1–2 weeks | Yes |
| **Phase 3** | Server SLA engine, EXIF-stripped uploads, rate limits | Critical (client tampering, GPS leaks, spam/DoS) | ~1–2 weeks | Yes |
| **Phase 4** | Officer portal, NGO escrow integration, monitoring | High (insider abuse, financial compliance, blind spots) | ~1–2 weeks | Yes (for real money/gov) |
| **Phase 5** | Expo mobile app + optional WhatsApp intake | Low (retention, reliable iOS push, offline UX) | Ongoing | No |

---

## Phase 0 — Immediate Security & Repo Hygiene (Day 1) ✅

Zero architectural changes. Completed with Bun migration.

- [x] **0.1 Patch vulnerable dependencies** — [package.json](package.json#L11-L16)
  - Upgraded `next` from `16.2.10` → **`16.5.3`** (fixes July 2026 advisories `CVE-2026-64642`, `CVE-2026-64641`, `CVE-2026-64646` and December 2026 advisories including `GHSA-4f2j-f7g9-g3gf`, `GHSA-rq6j-fh97-5944`, and DoS flaws).
  - Upgraded `react` and `react-dom` from `19.2.7` → **`19.2.9`** (addresses RSC advisories `CVE-2026-126187` and `CVE-2026-130165`).
  - Migrated to **Bun** (`bun.lock`, removed `package-lock.json`) and ran `bun audit fix` to patch **11 transitive vulnerabilities** (`baseline-browser-mapping` `2.11.0`, `browserslist` `4.28.7`, `nanoid` `3.3.18`, `postcss` `8.5.23`, `postcss-selector-parser` `6.1.5`, `source-map-js` `1.2.2`).
  - **Verified:** `bun audit` reports **0 vulnerabilities (150 packages checked)**; `bunx tsc --noEmit` and `bun run build -- --webpack` pass. *(Note: local Turbopack build hit `EPERM 127.0.0.1` loopback IPC in this environment; webpack build succeeded cleanly.)*

- [x] **0.2 Protect secrets in `.gitignore`** — [.gitignore](.gitignore)
  - Added `.env`, `.env.*`, `!.env.example`, and `.idea/`.

- [x] **0.3 Add baseline HTTP security headers** — [next.config.mjs](next.config.mjs)
  - Added `Content-Security-Policy` (tighter in production without `'unsafe-eval'`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`. *(Add `Strict-Transport-Security` once deployed over HTTPS.)*

- [x] **0.4 Restrict Service Worker caching** — [sw.js](public/sw.js)
  - Same-origin check, excludes `/api/*` and `/_next/data/*`, checks `res.ok && res.type === "basic"`, network-first for HTML navigations, cache-first only for static asset prefixes, resilient `Promise.allSettled` install, bumped cache to `civora-v2`.

---

## Phase 1 — Prototype Hardening & Bug Fixes (Days 2–3)

Fixes concrete flaws in the existing client code before introducing a backend.

- [x] **1.1 Tighten store action guards** — [store.ts](src/lib/store.ts#L48-L119)
  - In `fileIssue()`: set `reporterVerified: get().user.verified` instead of hardcoding `true`.
  - Guard `fileIssue()`, `metoo()`, `flagFake()`, `resolve()`, `markNoFunds()`, and `pledge()` on `get().user.verified`.
  - Prevent `metoo()` and `flagFake()` from running on `status === "resolved"` or `govResponse === "no_funds"` issues.
  - Add in-memory `votedIssueIds: Set<number>` / `flaggedIssueIds: Set<number>` in the prototype so one demo session can't spam `+ Me too` or `Not real` infinitely.
  - Add a visible prototype disclaimer banner where `resolve()` and `markNoFunds()` appear so reviewers know those controls move to the authority role in Phase 2.

- [x] **1.2 Harden client-side file selection & form validation** — [report/page.tsx](src/app/report/page.tsx#L22-L30)
  - Replace `f.type.startsWith("image/")` with an explicit allowlist: `["image/jpeg", "image/png", "image/webp"]` (explicitly **block `image/svg+xml`**).
  - Accept originals up to **20 MB**, resize to a 1600 px longest edge, and compress to **5 MB or less** before storing; enforce **max photo count** (4 photos per issue) with clear inline errors. Re-selecting a photo with matching file metadata replaces its attachment.
  - Enforce `maxLength` / trimmed validation on `title` (e.g., 5–120 chars) and `desc` (e.g., 0–2000 chars).
  - Use `crypto.getRandomValues()`? *(Skip OTP CSPRNG work in the mock UI if going straight to Phase 2—just keep the demo banner explicit and add a max-attempt counter like 5 tries before regenerating.)*

- [x] **1.3 Sanitize SVG seed helper** — [seed.ts](src/lib/seed.ts#L4-L7)
  - XML-escape `bg`, `fg`, and `label` in `svgPhoto()`; documented that user content must never be interpolated into SVG strings.

- [x] **1.4 Fix React hydration mismatches & render side effects**
  - Replace `openAuthExternal` module singleton in [AppShell.tsx](src/components/AppShell.tsx#L19-L29) with a Zustand flag (`authModalOpen`, `openAuth()`, `closeAuth()`).
  - Use deterministic seed time for SSR/first client render, then initialize demo timestamps on mount; route-relative timers now update through an effect-based clock.
  - Avoid calling `Date.now()` directly during SSR/initial render in:
    - [store.ts](src/lib/store.ts#L39) (`buildSeed(Date.now())`) — initialize on mount or use a fixed seed timestamp for SSR.
    - [Clock.tsx](src/components/Clock.tsx#L13), [IssueCard.tsx](src/components/IssueCard.tsx#L53), [EscalationLadder.tsx](src/components/EscalationLadder.tsx#L28), and [issue/[id]/page.tsx](src/app/issue/[id]/page.tsx#L41) — drive relative times from a `now` state updated inside `useEffect`.

- [x] **1.5 Fix remaining logic & UX edge cases**
  - [severity.ts](src/domain/severity.ts#L16-L19): replace naive `t.includes(w)` with **word-boundary regex matching** (`\b...\b`) so `"studied"`/`"diesel"` don't trigger `"die"` and `"fired"` doesn't trigger `"fire"`.
  - [CampaignCard.tsx](src/components/CampaignCard.tsx#L46): wire the `info` CTA button to a modal/drawer or external official link (`rel="noopener noreferrer"`) so it isn't a dead button.
  - [issue/[id]/page.tsx](src/app/issue/[id]/page.tsx#L17): validate `params.id` cleanly (reject non-numeric/`NaN`/negative IDs before lookup).
  - **Verify:** Production build and TypeScript check passed; browser confirmed `/issue/-1` shows “Invalid issue ID” and the campaign info CTA opens its dialog. **Manual follow-up:** inspect browser-console hydration warnings, invalid/oversized upload rejection, and repeated vote/flag clicks; those interactions were not manually exercised in this pass.

---


- [ ] **1.6 Add internationalization foundations for regional languages**
  - Add locale-aware language selection and translation dictionaries for the shared UI, forms, validation messages, and navigation; set the document language from the active locale.
  - Cover seeded campaign and authority labels while preserving citizen-submitted text in its original language; support right-to-left layout if a target language requires it.

- [ ] **1.7 Refine dark mode visual design**
  - Review dark surfaces, accent colors, text contrast, borders, and button states across every route, including hover and focus states.
  - Improve visual hierarchy and consistency for desktop and mobile; verify key screens in both light and dark themes.

## Phase 2 — Backend Foundation, Real Auth & Database Security (Weeks 1–2)

Moves trust from browser JS to PostgreSQL + Auth. This is the single most important architectural transition.

- [x] **2.1 Extract shared domain package & validation schemas**
  - [x] Move the pure domain modules (`types`, `credibility`, `format`, `ladder`, `severity`, and `time`) into `src/domain/`; keep the Zustand store and demo seed data in `src/lib/`.
  - [x] Add Zod schemas for `CreateIssueSchema`, `VoteSchema`, `FlagSchema`, and `AuthorityActionSchema` (plus `PledgeSchema` for the existing funding action).
  - [x] Use the schemas in the report form and client store actions so client-side behavior validates through the shared domain layer.
  - [x] Reuse shared schemas in authenticated server handlers for issue filing, votes, flags, and authority actions ([API routes](src/app/api/issues/)). The issue endpoint requires an area UUID and accepts no browser photo payload; RLS remains the authorization boundary.
  - Funding pledges remain a client-only demo and have no server write endpoint until the compliant funding work in Phase 4.2.

- [ ] **2.2 Provision Supabase (PostgreSQL + PostGIS + Storage)**
  - [ ] Choose a hosted deployment region near the first users and compatible with data-residency needs.
  - [x] Enable `postgis` and `pgcrypto` locally in the `extensions` schema via a versioned migration; both were verified in the local database.
  - [x] Provision the private `civora-issue-quarantine` bucket locally with a 20 MiB limit and JPEG/PNG/WebP MIME allowlist ([migration](supabase/migrations/20261230050000_create_civora_private_issue_upload_bucket.sql)). No object policies are granted yet; validation/sanitization and any public delivery bucket remain Phase 3.2 work.
  - Create core tables using **UUID primary keys** (replacing sequential `idSeq`):
    - [x] `areas` ([migration](supabase/migrations/20261229095245_create_areas_table.sql)): UUID primary key, self-referencing parent area, flexible `area_type`, optional WGS84 `geometry(MultiPolygon, 4326)` boundary, and RLS enabled with default deny. Policies remain in Phase 2.4.
    - [x] `authorities` ([migration](supabase/migrations/20261229100042_create_authorities_table.sql)): UUID primary key, self-referencing escalation parent, required area scope, flexible authority type, and RLS enabled with default deny. Policies remain in Phase 2.4.
    - [x] `user_roles` ([migration](supabase/migrations/20261229193008_create_user_roles_and_issues.sql)): UUID primary key, Auth user reference, constrained role values, optional authority/ward scope, and RLS enabled with default deny. Policies remain in Phase 2.4.
    - [x] `issues` ([migration](supabase/migrations/20261229193008_create_user_roles_and_issues.sql)): UUID primary key, reporter and current authority references, optional area and WGS84 point, declared/system/effective severity, status, government response, filing/escalation timestamps, and RLS enabled with default deny. Policies remain in Phase 2.4.
    - [x] `issue_photos` ([migration](supabase/migrations/20261229193652_create_issue_photos_votes_and_flags.sql)): Storage object path and validated image metadata (MIME, dimensions, SHA-256); no base64. RLS enabled; policies remain in Phase 2.4.
    - [x] `issue_votes` ([migration](supabase/migrations/20261229193652_create_issue_photos_votes_and_flags.sql)): composite primary key `(issue_id, user_id)` enforces one vote per account per issue. RLS enabled; policies remain in Phase 2.4.
    - [x] `issue_flags` ([migration](supabase/migrations/20261229193652_create_issue_photos_votes_and_flags.sql)): composite primary key `(issue_id, user_id)`, required reason, and pending moderation queue status; flags do not decrement vote counts. RLS enabled; policies remain in Phase 2.4.
    - [x] `escalations` ([migration](supabase/migrations/20261229193949_create_escalations_updates_campaigns.sql)): UUID-keyed append-only authority transition ledger; update/delete blocked by trigger. RLS enabled; insert/read policies remain in Phase 2.4.
    - [x] `issue_updates` ([migration](supabase/migrations/20261229193949_create_escalations_updates_campaigns.sql)): UUID-keyed official notes with optional Storage proof-image paths. RLS enabled; officer authorization remains in Phase 2.4.
    - [x] `campaigns` ([migration](supabase/migrations/20261229193949_create_escalations_updates_campaigns.sql)): UUID-keyed, area-scoped campaigns with author, status, and schedule fields. RLS enabled; verified `authority_officer`/`admin` authorship remains to be enforced by Phase 2.4 policies.

- [ ] **2.3 Replace demo OTP auth** — [AuthGate.tsx](src/components/AuthGate.tsx)
  - [x] Replace the displayed demo code with Supabase Phone Auth `signInWithOtp` / `verifyOtp` through server route handlers; accept international E.164 numbers.
  - [x] Add local fixed test OTPs and a 60-second resend cooldown in Supabase Auth config.
  - [ ] Add a five-attempt-per-five-minute verification limit per IP. The current `verify-otp` route has no attempt limiter; use shared storage for reliable enforcement across server instances before hosted release.
  - [x] Store and refresh sessions in `HttpOnly`, `SameSite=Lax` cookies, with `Secure` enabled in production, using `@supabase/ssr` and Next.js Proxy.
  - [x] Initialize the app's verified state from Supabase Auth's server-verified `phone_confirmed_at`; keep phone out of public issue data.
  - [ ] Set SMS OTP expiry to five minutes in the Auth configuration; the current Supabase CLI config does not expose a local SMS expiry option.
  - [ ] Configure hosted Supabase phone auth and a production SMS provider (plus country-specific registration such as India DLT) before real-user delivery.

- [x] **2.4 Implement strict Row-Level Security (RLS) & RBAC** — [RLS migration](supabase/migrations/20261229214948_implement_rls_and_rbac.sql), [policy tests](supabase/tests/rls_policies.test.sql)
  - [x] Enable RLS on every public application table with default-deny policies and least-privilege table/column grants.
  - [x] Allow public reads only for visible issues, safe photo/update/escalation metadata, reference areas/authorities, and published/scoped campaigns; omit reporter and author IDs from public views and block phone access.
  - [x] Auto-enroll phone-confirmed Auth users as residents. Permit issue filing only through `file_issue`, which assigns `reporter_id`, status, and the most specific active authority and computes initial severity on the server.
  - [x] Restrict votes and flags to verified residents, their own account, and active issues; composite keys prevent duplicates. Flags remain a moderation queue and never alter vote counts.
  - [x] Restrict issue resolution/no-funds updates and official issue notes to verified officers assigned to the current authority or admins. Scope campaign writes to assigned officers/admins.
  - [x] Deny client writes to the append-only escalation ledger. Photo metadata writes remain denied until the secure upload pipeline in Phase 3.2.
  - [x] **Verify:** 22 pgTAP policy checks pass for resident, anonymous, assigned-officer, and admin behavior, including duplicate votes/flags, issue creation, severity/authority assignment, campaign scope, and phone privacy.

---

## Phase 3 — Server-Side Escalations, Media Pipeline & Anti-Abuse (Weeks 3–4)

Removes all remaining client trust assumptions and protects production availability/privacy.

- [ ] **3.1 Move escalation & severity logic server-side**
  - Port `credOk()`, `effectiveSeverity()`, and `escalateStep()` from [credibility.ts](src/domain/credibility.ts) and [severity.ts](src/domain/severity.ts) to a server-side job (`pg_cron` + SQL function, or Supabase Edge Function / **Trigger.dev** / **Inngest**).
  - Run on a schedule (e.g., every 5–15 minutes) using `SELECT ... FOR UPDATE SKIP LOCKED` for idempotency so double-runs can never skip two rungs at once.
  - Write each transition to the append-only `escalations` table and trigger notifications.
  - Delete the client `setInterval(() => tick(), 1000)` loop from [providers.tsx](src/app/providers.tsx#L11-L14); clients only read authoritative timestamps and compute countdown display locally.
  - Note: Treat `RISK_WORDS` (or any future LLM severity score) as **advisory input only**; require resident corroboration to finalize high/critical escalation speed.

- [ ] **3.2 Build secure photo upload & sanitization pipeline**
  - Flow: client requests short-lived signed upload URL → uploads to **private/quarantine bucket** → Edge Function/worker validates **magic bytes** (JPEG/PNG/WebP only, reject SVG/polyglots), enforces max size/dimensions, **re-encodes to WebP/JPEG stripping all EXIF/GPS metadata**, writes clean object to public CDN bucket on a **separate domain/origin** with `X-Content-Type-Options: nosniff`, and deletes the raw upload.
  - Optionally run automated CSAM/NSFW/violence moderation before marking photos `visible = true`.

- [ ] **3.3 Enforce geospatial ward mapping & duplicate detection (PostGIS)**
  - Replace hardcoded `"Ward 42, Indiranagar"` with server-side `ST_Contains(area.geom, issue.location)` lookup.
  - When a user files an issue, query nearby open issues in the same category (`ST_DWithin` within e.g., 50–100m) and prompt them to **"+ Me too" the existing issue** instead of creating duplicates.

- [ ] **3.4 Add API rate limiting & bot defense**
  - Add **Upstash Redis** rate limits per IP, per phone/user, and per device:
    - OTP send (e.g., 3/hour per phone, 10/hour per IP)
    - Issue creation (e.g., 5/day per user)
    - Votes & flags (e.g., 30/hour per user)
  - Add **Cloudflare Turnstile** on web OTP send and web report submission.

- [ ] **3.5 Upgrade web data layer, responsiveness & SEO**
  - [x] Remove the fake phone bezel in [AppShell.tsx](src/components/AppShell.tsx#L36) and make layouts genuinely responsive (mobile-first single column, centered card/grid on desktop).
  - Add **TanStack Query** (or Server Components + revalidation) for fetching, pagination, caching, and optimistic vote UI.
  - Convert `/issue/[id]` and `/board` metadata to **server-rendered dynamic Open Graph tags** so WhatsApp/X shares preview live status (e.g., *"Unresolved for 14 days · Escalated to Zonal Asst. Commissioner"*).
  - Tighten CSP in `next.config.mjs` (remove `data:` from `img-src` once seeds move to Storage/CDN).
  - **Frontend complete:** removed the phone bezel, added responsive mobile/desktop navigation and two-column feed/campaign layouts; checked at 390 px and 1440 px with no horizontal overflow.
  - **Backend-dependent work remains:** query caching/pagination/optimistic API updates, live status Open Graph metadata, and removing `data:` from CSP after images move to Storage/CDN.

---

## Phase 4 — Authority Portal, Funding Safety & Observability (Weeks 5–6)

Prepares the system for real government officers, NGOs, and public scrutiny.

- [ ] **4.1 Build separate authority/admin portal**
  - Dedicated route group/subdomain (e.g., `/admin` or `ops.civora...`) with **mandatory MFA** (TOTP/passkey) for `authority_officer`, `ngo_partner`, and `admin` roles.
  - Workflows: view ward-scoped queue, attach resolution proof (photo + note), submit verified `no_funds` declaration (requires uploaded justification doc + supervisor sign-off before pausing escalation), moderate `issue_flags`, and publish scoped `campaigns`.
  - Consider a **dual-verification close flow**: when an officer marks an issue `resolved`, give the reporter + confirming residents a short window (e.g., 72 hrs) to dispute/reopen before finalizing.

- [ ] **4.2 Community funding compliance (never custody money)**
  - Remove demo `pledge()` mutation from client code.
  - Integrate a **licensed civic crowdfunding platform / verified 80G NGO partner** API for escrow, KYC, tax receipts, refunds, and disbursement.
  - Sync `fund_raised` strictly via **signed server-to-server webhooks** (HMAC verification + idempotency keys) and store public proof-of-spend links.

- [ ] **4.3 Observability, auditing & CI security checks**
  - Add **Sentry** (error tracking without leaking PII/phones in payloads).
  - Add GitHub Actions CI: `tsc --noEmit`, lint, `npm audit`, RLS test suite, secret scanning (e.g., `gitleaks`), and **Dependabot** / Renovate for Next.js & React patches.
  - Maintain documented backup/restore drills (Supabase PITR) and an incident response plan (compromised officer account, abusive campaign, mass spam).

---

## Phase 5 — Native Mobile & Low-Friction Intake (Post-MVP)

Execute only after validating citizen adoption on the responsive web app.

- [ ] **5.1 Build Expo (React Native) citizen app**
  - Reuse `packages/domain` unchanged.
  - Add **Expo Notifications** (APNs + FCM) for escalation/resolution alerts (solves iOS web push limitations).
  - Add `expo-image-manipulator` (client-side resize + compression + EXIF strip before upload) and `expo-location`.
  - Add offline draft queueing (`expo-sqlite` / MMKV) for areas with flaky cellular coverage.
  - *Note:* Still enforce all server-side validations, EXIF stripping, and rate limits—never trust the mobile binary either.

- [ ] **5.2 Optional WhatsApp Business API intake bot** *(high ROI for India)*
  - Let residents send a photo + location pin + short caption over WhatsApp, linked via verified phone number, routing into the exact same backend validation & PostGIS duplicate-detection pipeline.

---

## Open Decisions to Lock In Before Phase 2

1. **Resolution trust model:** Should `authority_officer` alone be able to mark an issue `resolved`, or should residents get a dispute/reopen window (recommended: 72-hour reopen window with photo proof)?
2. **SMS & DLT setup:** Confirm your SMS provider (e.g., MSG91 vs. Twilio) and start India DLT entity/template registration before Week 1 ends.
3. **Hosting & data residency:** Confirm whether you want Supabase Cloud (`ap-south-1` Mumbai) or self-hosted Postgres/PostGIS on AWS/GCP Mumbai.
4. **MVP launch platform:** Confirm launching **responsive Next.js web first** (Phase 0–4) before building the Expo native app (Phase 5).
5. **Moderation policy for `no_funds`:** Decide whether `no_funds` pauses escalation immediately or requires a second-tier authority/admin approval so it can't be abused to stall escalations.

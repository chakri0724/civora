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
  - [severity.ts](src/lib/severity.ts#L16-L19): replace naive `t.includes(w)` with **word-boundary regex matching** (`\b...\b`) so `"studied"`/`"diesel"` don't trigger `"die"` and `"fired"` doesn't trigger `"fire"`.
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

- [ ] **2.1 Extract shared domain package & validation schemas**
  - Move `src/lib/` pure TypeScript modules (excluding `store.ts` and `seed.ts`) into a shared location (e.g., `packages/domain/` in a `pnpm` workspace, or `src/domain/` for now).
  - Add **Zod** schemas for all inputs (`CreateIssueSchema`, `VoteSchema`, `FlagSchema`, `AuthorityActionSchema`) and reuse them on both client and server.

- [ ] **2.2 Provision Supabase (PostgreSQL + PostGIS + Storage)**
  - Choose deployment region close to users (e.g., Mumbai `ap-south-1` if India data residency/latency matters).
  - Enable `postgis` and `pgcrypto` extensions.
  - Create core tables using **UUID primary keys** (replacing sequential `idSeq`):
    - `areas` (ward polygons via `geometry(MultiPolygon, 4326)`)
    - `authorities` (self-referencing `parent_authority_id` for the escalation ladder)
    - `user_roles` (`resident` | `authority_officer` | `ngo_partner` | `admin`, optional `authority_id` / `ward_id` scope)
    - `issues` (store `reporter_id`, `location geometry(Point, 4326)`, `declared_sev`, `system_sev`, `effective_sev`, `current_authority_id`, `status`, `gov_response`, `filed_at`, `last_escalated_at`)
    - `issue_photos` (storage path, MIME, width/height, SHA-256 hash—no base64)
    - `issue_votes` (`PRIMARY KEY (issue_id, user_id)` — enforces one "me too" per account!)
    - `issue_flags` (`PRIMARY KEY (issue_id, user_id)` + `reason` — goes to moderation queue instead of silently decrementing `metoo`)
    - `escalations` (**append-only** ledger: `issue_id`, `from_authority_id`, `to_authority_id`, `triggered_at`, `reason`)
    - `issue_updates` (official notes, resolution proof photos)
    - `campaigns` (scoped by `area_id`, authored only by verified `authority_officer`/`admin`)

- [ ] **2.3 Replace demo OTP auth** — [AuthGate.tsx](src/components/AuthGate.tsx)
  - Integrate **Supabase Phone Auth** backed by **MSG91 / Twilio** (for India, start **DLT SMS template registration** early—it takes time!).
  - Use short-lived OTPs (5 min), strict max attempts (3–5), and server-enforced resend cooldowns (60s).
  - **Never expose phone numbers** in public queries or `issues` rows. Create a public-safe view/DTO exposing only `reporter_verified: boolean` (and an optional opaque handle).
  - Store session in `HttpOnly`, `Secure`, `SameSite=Lax` cookies via `@supabase/ssr` (not `localStorage`).

- [ ] **2.4 Implement strict Row-Level Security (RLS) & RBAC**
  - Enable RLS on **every** table (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`). Default deny.
  - Define exact policies:
    - Public `SELECT`: non-hidden `issues`, `issue_photos`, `escalations`, `authorities`, `campaigns`, `issue_updates` (no PII).
    - `issues` `INSERT`: verified resident only; server computes `reporter_id = auth.uid()`, `status = 'open'`, `level = 0`, and `system_sev` (ignore client-supplied status/level/verified flags).
    - `issue_votes` `INSERT`/`DELETE`: verified resident only, own `user_id` only, only while issue is open/escalated.
    - `issue_flags` `INSERT`: verified resident only, own `user_id` only (triggers moderator threshold review, **never** directly lowers `metoo`).
    - `issues` `UPDATE` (`resolved`, `gov_response = 'no_funds'`, official notes): **only** `authority_officer` assigned to the issue's current authority (or `admin`).
    - `escalations`: **no client `INSERT`/`UPDATE`/`DELETE`**—only the server service role / security-definer cron job can write.
    - `campaigns`: `INSERT`/`UPDATE` **only** by `authority_officer`/`admin` for their assigned ward/city.
  - **Verify:** Write automated policy tests verifying an anonymous user and a normal resident cannot escalate, resolve, mark `no_funds`, cast 2 votes, or read another user's phone number.

---

## Phase 3 — Server-Side Escalations, Media Pipeline & Anti-Abuse (Weeks 3–4)

Removes all remaining client trust assumptions and protects production availability/privacy.

- [ ] **3.1 Move escalation & severity logic server-side**
  - Port `credOk()`, `effectiveSeverity()`, and `escalateStep()` from [credibility.ts](src/lib/credibility.ts) and [severity.ts](src/lib/severity.ts) to a server-side job (`pg_cron` + SQL function, or Supabase Edge Function / **Trigger.dev** / **Inngest**).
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

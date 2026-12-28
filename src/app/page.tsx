"use client";

import Link from "next/link";
import { useCivora } from "@/lib/store";

const STEPS = [
  { number: "01", title: "Report with evidence", body: "Describe the local issue and attach a photo." },
  { number: "02", title: "Build a credible case", body: "Nearby residents can confirm they see it too." },
  { number: "03", title: "Follow the response", body: "Track how the issue moves through the authority ladder." },
];

export default function HomePage() {
  const user = useCivora((s) => s.user);

  return (
    <section className="grid w-full grid-cols-1 items-stretch gap-5 py-3 lg:grid-cols-[1.05fr_0.95fr] lg:gap-7">
      <div className="relative flex min-h-[440px] flex-col justify-between overflow-hidden rounded-3xl bg-ladder p-6 text-paper shadow-sm sm:p-9 lg:min-h-[560px] lg:p-11">
        <div className="relative z-10">
          <div className="inline-flex rounded-full border border-white/25 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white/85">
            Citizen-owned · Local action
          </div>
          <h1 className="mt-7 max-w-2xl text-4xl font-extrabold leading-[1.06] tracking-tight sm:text-5xl lg:text-[3.5rem]">
            Local problems deserve a clear path to action.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-white/75 sm:text-lg">
            Report civic issues, add photo evidence, and follow each step as your community and local authorities respond.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/feed"
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-paper px-5 text-sm font-bold text-ink transition hover:bg-card"
            >
              Explore nearby issues
            </Link>
            {!user.verified && (
              <Link
                href="/verify?returnTo=%2F"
                className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/35 px-5 text-sm font-bold text-white transition hover:bg-white/10"
              >
                Verify your number
              </Link>
            )}
          </div>
        </div>

        <div className="relative z-10 mt-10 flex flex-wrap gap-x-5 gap-y-2 text-[11px] font-semibold text-white/65">
          <span>Photo evidence</span>
          <span>Community confirmations</span>
          <span>Public escalation trail</span>
        </div>
        <div aria-hidden className="absolute -bottom-24 -right-24 h-80 w-80 rounded-full border border-white/10" />
        <div aria-hidden className="absolute -bottom-12 -right-12 h-56 w-56 rounded-full border border-white/10" />
      </div>

      <div className="flex min-h-[440px] flex-col rounded-3xl border border-line bg-card p-6 shadow-sm sm:p-9 lg:min-h-[560px] lg:p-10">
        <div className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-escalate">How Civora works</div>
        <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">A report with a visible next step.</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Every issue has a public status and a clear trail, so residents can see whether it is waiting, moving, or resolved.
        </p>

        <div className="mt-7 flex-1 space-y-3">
          {STEPS.map((step) => (
            <div key={step.number} className="flex gap-4 rounded-2xl border border-line bg-paper p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ladder text-[11px] font-extrabold text-white">
                {step.number}
              </span>
              <div>
                <h3 className="text-sm font-bold text-ink">{step.title}</h3>
                <p className="mt-1 text-[12px] leading-relaxed text-muted">{step.body}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 rounded-2xl border border-ladder/20 bg-ladder/[0.06] p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wide text-muted">Prototype</div>
              <div className="mt-1 text-sm font-bold text-ink">Try the seeded issue feed</div>
            </div>
            <Link href="/feed" aria-label="Open the issue feed" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ladder text-xl text-white">
              →
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

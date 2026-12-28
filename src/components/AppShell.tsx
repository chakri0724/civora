"use client";

import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useCivora } from "@/lib/store";
import { AuthGate } from "./AuthGate";
import { BottomNav } from "./BottomNav";
import { Wordmark } from "./Logo";
import { VerifiedTick } from "./Pills";
import { ThemeToggle } from "./ThemeToggle";

const TITLES: Record<string, { title: string; sub: string }> = {
  "/feed": { title: "Nearby issues", sub: "Live in your ward — tap “+” to raise one." },
  "/report": { title: "Raise an issue", sub: "Reaches the lowest authority — then climbs if ignored." },
  "/board": { title: "Accountability", sub: "Who acts, and who lets it escalate past them." },
  "/campaigns": { title: "Government campaigns", sub: "Official notices & awareness drives from authorities." },
};

export function requestAuth() {
  if (typeof window !== "undefined") {
    const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    window.location.assign(`/verify?returnTo=${encodeURIComponent(returnTo)}`);
  }
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useCivora((s) => s.user);
  const showAuth = useCivora((s) => s.authModalOpen);
  const closeAuth = useCivora((s) => s.closeAuth);

  const isHome = pathname === "/";
  const isVerify = pathname === "/verify";
  const isDetail = pathname.startsWith("/issue/");
  const isCollection = pathname === "/feed" || pathname === "/campaigns";
  const head = TITLES[pathname] ?? { title: "Issue detail", sub: "Full report, photos and escalation trail." };
  const maskedPhone = user.phone ? `+91 ${user.phone.slice(0, 2)}XXXX${user.phone.slice(-2)}` : "";

  return (
    <div className="min-h-screen bg-paper">
      <div className="relative mx-auto flex min-h-screen w-full max-w-7xl flex-col bg-paper">
        {showAuth && !isVerify && <AuthGate onClose={closeAuth} />}

        {!isVerify && <>
        <header className="relative z-10 shrink-0 border-b border-line bg-card px-4 pb-4 pt-5 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <Wordmark markSize={30} />
            <div className="flex items-center gap-2 text-[11px] font-bold text-verify">
              <ThemeToggle />
              {user.verified ? (
                <>
                  <VerifiedTick size={15} />
                  <span>Verified · {maskedPhone}</span>
                </>
              ) : (
                <Link href={`/verify?returnTo=${encodeURIComponent(pathname)}`} className="rounded-full border border-line bg-paper px-3 py-1.5 text-muted transition hover:text-verify">
                  Verify your number
                </Link>
              )}
            </div>
          </div>
          {!isHome && <div className="mt-3 flex items-center gap-2.5">
            {isDetail && (
              <button onClick={() => router.back()} aria-label="Back" className="text-ink">
                <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" stroke="currentColor" fill="none" strokeWidth={2.2}>
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </button>
            )}
            <div>
              <h1 className="text-[19px] font-bold tracking-tight m-0">{head.title}</h1>
              <p className="text-[12.5px] text-muted m-0">{head.sub}</p>
            </div>
          </div>}
        </header>

        {!isDetail && !isHome && <BottomNav />}
        <main
          className={`mx-auto w-full flex-1 ${
            isHome
              ? "max-w-7xl px-4 pb-6 pt-6 sm:px-6 lg:px-10"
              : `px-4 pb-24 pt-4 sm:px-6 md:pb-10 lg:px-8 ${isCollection ? "max-w-6xl" : pathname === "/report" ? "max-w-3xl" : "max-w-5xl"}`
          }`}
        >
          {children}
        </main>
        </>}
        {isVerify && children}
      </div>
    </div>
  );
}

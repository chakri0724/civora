"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  {
    href: "/feed",
    label: "Feed",
    icon: (
      <>
        <path d="M3 10.5 12 4l9 6.5" />
        <path d="M5 9.5V20h14V9.5" />
        <path d="M9.5 20v-6h5v6" />
      </>
    ),
  },
  {
    href: "/campaigns",
    label: "Campaigns",
    icon: (
      <>
        <path d="M3 11l16-6v14L3 13z" />
        <path d="M8 12v6l3 1" />
      </>
    ),
  },
];

const rightTab = {
  href: "/board",
  label: "Board",
  icon: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
};

export function BottomNav() {
  const pathname = usePathname();
  const active = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 flex h-16 border-t border-line bg-card/95 pb-1.5 backdrop-blur md:sticky md:top-0 md:bottom-auto md:h-14 md:justify-center md:border-b md:border-t-0 md:pb-0">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold pt-2 md:max-w-40 md:flex-row md:gap-2 md:pt-0 md:text-xs ${
            active(t.href) ? "text-escalate" : "text-muted"
          }`}
        >
          <svg viewBox="0 0 24 24" className="h-[23px] w-[23px] md:h-5 md:w-5" stroke="currentColor" fill="none" strokeWidth={1.9}>
            {t.icon}
          </svg>
          {t.label}
        </Link>
      ))}

      <Link href="/report" className="relative -top-3.5 flex w-[58px] flex-col items-center md:top-0 md:w-auto md:flex-row md:gap-2 md:px-5">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ink text-paper shadow-lg active:scale-95 md:h-9 md:w-9">
          <svg viewBox="0 0 24 24" className="w-[26px] h-[26px]" stroke="currentColor" fill="none" strokeWidth={2.4}>
            <path d="M12 5v14M5 12h14" />
          </svg>
        </span>
        <span className="mt-0.5 text-[10px] font-bold text-ink md:mt-0 md:text-xs">Report</span>
      </Link>

      <Link
        href={rightTab.href}
        className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold pt-2 md:max-w-40 md:flex-row md:gap-2 md:pt-0 md:text-xs ${
          active(rightTab.href) ? "text-escalate" : "text-muted"
        }`}
      >
        <svg viewBox="0 0 24 24" className="h-[23px] w-[23px] md:h-5 md:w-5" stroke="currentColor" fill="none" strokeWidth={1.9}>
          {rightTab.icon}
        </svg>
        {rightTab.label}
      </Link>
    </nav>
  );
}

"use client";

import { CAMPAIGNS } from "@/lib/seed";
import { CampaignCard } from "@/components/CampaignCard";

export default function CampaignsPage() {
  return (
    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
      <div className="mb-0 rounded-r-xl border border-line border-l-[3px] border-l-ladder bg-ladder/[0.06] px-3.5 py-3 text-[12.5px] leading-relaxed text-muted md:col-span-2">
        Official awareness campaigns and notices posted by verified government bodies. Read-only — this is where authorities
        speak to residents.
      </div>
      {CAMPAIGNS.map((c, i) => (
        <CampaignCard key={i} campaign={c} />
      ))}
    </div>
  );
}

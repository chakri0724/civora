"use client";

import { useEffect, useState } from "react";
import { CAMPAIGNS } from "@/lib/seed";
import { CampaignCard } from "@/components/CampaignCard";
import type { Campaign } from "@/domain/types";

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch("/api/campaigns")
      .then(async (response) => {
        if (!response.ok) throw new Error("Campaign request failed");
        return response.json();
      })
      .then((payload) => {
        if (!active) return;
        if (payload.configured && Array.isArray(payload.campaigns)) {
          setCampaigns(payload.campaigns);
        } else {
          setCampaigns(CAMPAIGNS);
        }
      })
      .catch(() => { if (active) setLoadError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
      <div className="mb-0 rounded-r-xl border border-line border-l-[3px] border-l-ladder bg-ladder/[0.06] px-3.5 py-3 text-[12.5px] leading-relaxed text-muted md:col-span-2">
        Official awareness campaigns and notices posted by verified government bodies. Read-only — this is where authorities
        speak to residents.
      </div>
      {loading && <div className="md:col-span-2 text-center text-sm text-muted py-5">Loading campaigns…</div>}
      {loadError && <div role="status" className="md:col-span-2 text-center text-sm text-muted py-5">Campaigns could not be loaded right now.</div>}
      {!loading && !loadError && campaigns.length === 0 && <div className="md:col-span-2 text-center text-sm text-muted py-5">No published campaigns yet.</div>}
      {campaigns.map((c, i) => (
        <CampaignCard key={c.id ?? `${c.title}-${i}`} campaign={c} />
      ))}
    </div>
  );
}

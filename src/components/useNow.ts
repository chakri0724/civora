"use client";

import { useEffect, useState } from "react";
import { useCivora } from "@/lib/store";
import { DEMO_SEED_TIME } from "@/domain/time";

export function useNow(intervalMs = 1000): number {
  const initializeDemo = useCivora((s) => s.initializeDemo);
  const [now, setNow] = useState(DEMO_SEED_TIME);

  useEffect(() => {
    initializeDemo();
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [initializeDemo, intervalMs]);

  return now;
}

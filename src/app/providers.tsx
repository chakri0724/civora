"use client";

import { useEffect } from "react";
import { useCivora } from "@/lib/store";
import type { User } from "@/domain/types";

export function Providers({ children, initialUser }: { children: React.ReactNode; initialUser: User }) {
  const tick = useCivora((s) => s.tick);
  const initializeDemo = useCivora((s) => s.initializeDemo);
  const setUser = useCivora((s) => s.setUser);
  const setDatabaseIssues = useCivora((s) => s.setDatabaseIssues);

  useEffect(() => {
    initializeDemo();
  }, [initializeDemo]);

  useEffect(() => {
    setUser(initialUser);
  }, [initialUser, setUser]);

  useEffect(() => {
    let active = true;
    void fetch("/api/issues")
      .then((response) => response.ok ? response.json() : null)
      .then((payload) => {
        if (active && payload?.configured && Array.isArray(payload.issues)) setDatabaseIssues(payload.issues);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [setDatabaseIssues]);

  // Escalation engine — runs every second in the prototype.
  // In production this logic lives server-side on a schedule; the client only reads.
  useEffect(() => {
    const id = setInterval(() => tick(), 1000);
    return () => clearInterval(id);
  }, [tick]);

  // Register the service worker for PWA/offline/installability.
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  return <>{children}</>;
}

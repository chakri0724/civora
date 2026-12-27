"use client";

import { create } from "zustand";
import type { Issue, Severity, User } from "./types";
import { LADDER } from "./ladder";
import { buildSeed } from "./seed";
import { credOk, escalateStep } from "./credibility";
import { DEMO_SEED_TIME } from "./time";

const FUND_GOAL_BY_CAT: Record<string, number> = {
  "Roads & potholes": 180000,
  "Water supply": 120000,
  "Sanitation & garbage": 90000,
  Streetlights: 40000,
  "Drainage / flooding": 250000,
  "Public safety": 150000,
};

export interface NewIssueInput {
  title: string;
  cat: string;
  declaredSev: Severity;
  desc: string;
  photos: string[];
}

interface CivoraState {
  issues: Issue[];
  user: User;
  idSeq: number;
  votedIssueIds: Set<number>;
  flaggedIssueIds: Set<number>;
  demoInitialized: boolean;
  authModalOpen: boolean;
  setUser: (u: User) => void;
  initializeDemo: () => void;
  openAuth: () => void;
  closeAuth: () => void;
  fileIssue: (input: NewIssueInput) => void;
  metoo: (id: number) => void;
  resolve: (id: number) => void;
  flagFake: (id: number) => void;
  markNoFunds: (id: number) => void;
  pledge: (id: number) => void;
  tick: () => void;
}

const seeded = buildSeed(DEMO_SEED_TIME);

export const useCivora = create<CivoraState>((set, get) => ({
  issues: seeded,
  user: { verified: false, phone: null },
  idSeq: seeded.length + 1,
  votedIssueIds: new Set(),
  flaggedIssueIds: new Set(),
  demoInitialized: false,
  authModalOpen: true,

  setUser: (u) => set({ user: u }),
  initializeDemo: () =>
    set((s) => {
      if (s.demoInitialized) return s;
      const issues = buildSeed(Date.now());
      return { issues, idSeq: issues.length + 1, demoInitialized: true };
    }),
  openAuth: () => set({ authModalOpen: true }),
  closeAuth: () => set({ authModalOpen: false }),

  fileIssue: (input) =>
    set((s) => {
      if (!s.user.verified) return s;
      const t = Date.now();
      const issue: Issue = {
        id: s.idSeq,
        title: input.title.trim() || "Untitled issue",
        cat: input.cat,
        ward: "Ward 42, Indiranagar",
        city: "Bengaluru",
        desc: input.desc.trim(),
        photos: input.photos.slice(),
        declaredSev: input.declaredSev,
        reporterVerified: s.user.verified,
        filed: t,
        level: 0,
        status: "open",
        metoo: 0,
        histDays: null,
        resolvedMs: null,
        govResponse: null,
        fundGoal: 0,
        fundRaised: 0,
        fundPartner: null,
        lastTick: t,
        rungs: LADDER.map((_, i) => ({ reachedAt: i === 0 ? t : null, resolvedAt: null })),
      };
      return { issues: [issue, ...s.issues], idSeq: s.idSeq + 1 };
    }),

  metoo: (id) =>
    set((s) => {
      if (!s.user.verified || s.votedIssueIds.has(id)) return s;
      const issue = s.issues.find((is) => is.id === id);
      if (!issue || issue.status === "resolved" || issue.govResponse === "no_funds") return s;

      const votedIssueIds = new Set(s.votedIssueIds);
      votedIssueIds.add(id);
      return {
        votedIssueIds,
        issues: s.issues.map((is) => {
          if (is.id !== id) return is;
          const next = { ...is, metoo: is.metoo + 1 };
          if (next.status === "open" && credOk(next)) next.lastTick = Date.now();
          return next;
        }),
      };
    }),

  resolve: (id) =>
    set((s) => ({
      issues: !s.user.verified ? s.issues : s.issues.map((is) => {
        if (is.id !== id) return is;
        const t = Date.now();
        const rungs = is.rungs.map((r, i) => (i === is.level ? { ...r, resolvedAt: t } : r));
        return { ...is, status: "resolved" as const, rungs, resolvedMs: t - is.filed, lastTick: null };
      }),
    })),

  flagFake: (id) =>
    set((s) => {
      if (!s.user.verified || s.flaggedIssueIds.has(id)) return s;
      const issue = s.issues.find((is) => is.id === id);
      if (!issue || issue.status === "resolved" || issue.govResponse === "no_funds") return s;

      const flaggedIssueIds = new Set(s.flaggedIssueIds);
      flaggedIssueIds.add(id);
      return {
        flaggedIssueIds,
        issues: s.issues.map((is) =>
          is.id === id ? { ...is, metoo: Math.max(0, is.metoo - 1) } : is
        ),
      };
    }),

  markNoFunds: (id) =>
    set((s) => ({
      issues: !s.user.verified ? s.issues : s.issues.map((is) =>
        is.id === id
          ? {
              ...is,
              govResponse: "no_funds" as const,
              fundGoal: FUND_GOAL_BY_CAT[is.cat] ?? 100000,
              fundRaised: 0,
              fundPartner: "Namma Ward Foundation (verified 80G NGO)",
            }
          : is
      ),
    })),

  pledge: (id) =>
    set((s) => ({
      issues: !s.user.verified ? s.issues : s.issues.map((is) =>
        is.id === id && is.fundRaised < is.fundGoal
          ? { ...is, fundRaised: Math.min(is.fundGoal, is.fundRaised + Math.round(is.fundGoal * 0.12)) }
          : is
      ),
    })),

  tick: () => {
    const now = Date.now();
    const { issues } = get();
    let changed = false;
    const next = issues.map((is) => {
      const stepped = escalateStep(is, now, LADDER.length);
      if (stepped) {
        changed = true;
        return stepped;
      }
      return is;
    });
    if (changed) set({ issues: next });
  },
}));

export function getIssue(id: number): Issue | undefined {
  return useCivora.getState().issues.find((i) => i.id === id);
}

"use client";

import { create } from "zustand";
import type { Issue, User } from "@/domain/types";
import { LADDER } from "@/domain/ladder";
import { buildSeed } from "./seed";
import { credOk, escalateStep } from "@/domain/credibility";
import { DEMO_SEED_TIME } from "@/domain/time";
import { AuthorityActionSchema, CreateIssueSchema, FlagSchema, PledgeSchema, VoteSchema } from "@/domain/schemas";
import type { CreateIssueInput } from "@/domain/schemas";

const FUND_GOAL_BY_CAT: Record<string, number> = {
  "Roads & potholes": 180000,
  "Water supply": 120000,
  "Sanitation & garbage": 90000,
  Streetlights: 40000,
  "Drainage / flooding": 250000,
  "Public safety": 150000,
};

export type NewIssueInput = CreateIssueInput;

interface CivoraState {
  issues: Issue[];
  user: User;
  idSeq: number;
  votedIssueIds: Set<number | string>;
  flaggedIssueIds: Set<number | string>;
  demoInitialized: boolean;
  authModalOpen: boolean;
  setUser: (u: User) => void;
  initializeDemo: () => void;
  openAuth: () => void;
  closeAuth: () => void;
  fileIssue: (input: NewIssueInput) => void;
  addDatabaseIssue: (issue: Issue) => void;
  setDatabaseIssues: (issues: Issue[]) => void;
  metoo: (id: number | string) => void;
  resolve: (id: number | string) => void;
  flagFake: (id: number | string) => void;
  markNoFunds: (id: number | string) => void;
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
  authModalOpen: false,

  setUser: (u) => set({ user: u }),
  initializeDemo: () =>
    set((s) => {
      if (s.demoInitialized) return s;
      const issues = buildSeed(Date.now());
      return { issues, idSeq: issues.length + 1, demoInitialized: true };
    }),
  openAuth: () => set({ authModalOpen: true }),
  closeAuth: () => set({ authModalOpen: false }),

  fileIssue: (input) => {
    const parsed = CreateIssueSchema.safeParse(input);
    if (!parsed.success) return;
    set((s) => {
      if (!s.user.verified) return s;
      const t = Date.now();
      const issue: Issue = {
        id: s.idSeq,
        title: parsed.data.title,
        cat: parsed.data.cat,
        ward: "Local ward",
        city: "Local area",
        desc: parsed.data.desc,
        photos: parsed.data.photos.slice(),
        declaredSev: parsed.data.declaredSev,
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
    });
  },

  addDatabaseIssue: (issue) => set((s) => ({ issues: [issue, ...s.issues.filter((item) => item.id !== issue.id)] })),
  setDatabaseIssues: (issues) => set({
    issues,
    votedIssueIds: new Set(issues.filter((issue) => issue.hasVoted).map((issue) => issue.id)),
    flaggedIssueIds: new Set(issues.filter((issue) => issue.hasFlagged).map((issue) => issue.id)),
  }),

  metoo: (id) => {
    if (!VoteSchema.safeParse({ issueId: id }).success) return;
    if (typeof id === "string") {
      void fetch("/api/issues/votes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ issueId: id }) })
        .then(async (response) => {
          if (!response.ok) throw new Error("Vote could not be recorded.");
          set((s) => ({ votedIssueIds: new Set(s.votedIssueIds).add(id), issues: s.issues.map((item) => item.id === id ? { ...item, metoo: item.metoo + 1 } : item) }));
        }).catch(() => {});
      return;
    }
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
    });
  },

  resolve: (id) => {
    if (!AuthorityActionSchema.safeParse({ issueId: id, action: "resolve" }).success) return;
    if (typeof id === "string") {
      void fetch("/api/issues/authority-action", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ issueId: id, action: "resolve" }) })
        .then((response) => { if (!response.ok) throw new Error(); set((s) => ({ issues: s.issues.map((item) => item.id === id ? { ...item, status: "resolved" as const, lastTick: null, resolvedMs: Date.now() - item.filed } : item) })); }).catch(() => {});
      return;
    }
    set((s) => ({
      issues: !s.user.verified ? s.issues : s.issues.map((is) => {
        if (is.id !== id) return is;
        const t = Date.now();
        const rungs = is.rungs.map((r, i) => (i === is.level ? { ...r, resolvedAt: t } : r));
        return { ...is, status: "resolved" as const, rungs, resolvedMs: t - is.filed, lastTick: null };
      }),
    }));
  },

  flagFake: (id) => {
    if (!FlagSchema.safeParse({ issueId: id }).success) return;
    if (typeof id === "string") {
      void fetch("/api/issues/flags", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ issueId: id }) })
        .then((response) => { if (!response.ok) throw new Error(); set((s) => ({ flaggedIssueIds: new Set(s.flaggedIssueIds).add(id) })); }).catch(() => {});
      return;
    }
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
    });
  },

  markNoFunds: (id) => {
    if (!AuthorityActionSchema.safeParse({ issueId: id, action: "no_funds" }).success) return;
    if (typeof id === "string") {
      void fetch("/api/issues/authority-action", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ issueId: id, action: "no_funds" }) })
        .then((response) => { if (!response.ok) throw new Error(); set((s) => ({ issues: s.issues.map((item) => item.id === id ? { ...item, govResponse: "no_funds" as const } : item) })); }).catch(() => {});
      return;
    }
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
    }));
  },

  pledge: (id) => {
    if (!PledgeSchema.safeParse({ issueId: id }).success) return;
    set((s) => ({
      issues: !s.user.verified ? s.issues : s.issues.map((is) =>
        is.id === id && is.fundRaised < is.fundGoal
          ? { ...is, fundRaised: Math.min(is.fundGoal, is.fundRaised + Math.round(is.fundGoal * 0.12)) }
          : is
      ),
    }));
  },

  tick: () => {
    const now = Date.now();
    const { issues } = get();
    let changed = false;
    const next = issues.map((is) => {
      if (typeof is.id === "string") return is;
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

export function getIssue(id: number | string): Issue | undefined {
  return useCivora.getState().issues.find((i) => i.id === id);
}

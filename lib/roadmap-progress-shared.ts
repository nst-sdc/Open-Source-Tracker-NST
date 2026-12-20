/**
 * lib/roadmap-progress-shared.ts
 *
 * Rules for a student's own roadmap progress, shared by the page, the API
 * and the admin view. Pure: no store access.
 */
import { ROADMAPS, type Roadmap, type RoadmapStep } from './roadmap';

export interface RoadmapProgress {
  github: string;
  name?: string;
  avatarUrl?: string;
  /** The roadmap the person is following now. */
  program: string;
  /** Steps marked done, per roadmap id. */
  done: Record<string, string[]>;
  /** Personal checkpoints ticked by hand, as "step:check" (lib/roadmap-checks.ts); shared by every roadmap. */
  checks?: string[];
  /** Organisation checkpoints ticked by hand, per organisation login (lowercase); shared by every roadmap. */
  orgChecks?: Record<string, string[]>;
  updatedAt: string;
}

export interface Position {
  doneCount: number;
  total: number;
  /** The first step not yet done; null when every step is done. */
  current: RoadmapStep | null;
  /** 1-based number of the current step (total + 1 when finished). */
  number: number;
}

/** Keeps only real step ids of that roadmap, once each, in the roadmap's order. Null for an unknown roadmap. */
export function cleanDone(programId: unknown, done: unknown): { program: Roadmap; done: string[] } | null {
  const program = ROADMAPS.find((r) => r.id === programId);
  if (!program || !Array.isArray(done)) return null;
  const wanted = new Set(done.filter((d): d is string => typeof d === 'string'));
  return { program, done: program.steps.filter((s) => wanted.has(s.id)).map((s) => s.id) };
}

/** Where someone is on a roadmap. */
export function positionOf(roadmap: Roadmap, done: ReadonlyArray<string>): Position {
  const set = new Set(done);
  const steps = roadmap.steps;
  const i = steps.findIndex((s) => !set.has(s.id));
  return {
    doneCount: steps.filter((s) => set.has(s.id)).length,
    total: steps.length,
    current: i === -1 ? null : steps[i],
    number: i === -1 ? steps.length + 1 : i + 1,
  };
}

type Who = { github: string; name?: string; avatarUrl?: string };

function base(prev: RoadmapProgress | null, who: Who, now: Date): RoadmapProgress {
  return {
    github: who.github,
    ...(who.name ? { name: who.name } : prev?.name ? { name: prev.name } : {}),
    ...(who.avatarUrl ? { avatarUrl: who.avatarUrl } : prev?.avatarUrl ? { avatarUrl: prev.avatarUrl } : {}),
    program: prev?.program ?? ROADMAPS[0].id,
    done: prev?.done ?? {},
    ...(prev?.checks ? { checks: prev.checks } : {}),
    ...(prev?.orgChecks ? { orgChecks: prev.orgChecks } : {}),
    updatedAt: now.toISOString(),
  };
}

/** Merges one roadmap's done list into a person's record, and makes it their current roadmap. */
export function withDone(prev: RoadmapProgress | null, who: Who, program: string, done: string[], now: Date): RoadmapProgress {
  const next = base(prev, who, now);
  return { ...next, program, done: { ...next.done, [program]: done } };
}

/** Replaces the personal checkpoints ticked by hand. */
export function withChecks(prev: RoadmapProgress | null, who: Who, checks: string[], now: Date): RoadmapProgress {
  return { ...base(prev, who, now), checks };
}

/** Most organisations one person keeps checklists for; the oldest beyond it are dropped. */
export const MAX_CHECKLIST_ORGS = 12;

/** Replaces one organisation's ticked checkpoints; an empty list removes it. */
export function withOrgChecks(prev: RoadmapProgress | null, who: Who, org: string, checks: string[], now: Date): RoadmapProgress {
  const next = base(prev, who, now);
  const rest = Object.entries(next.orgChecks ?? {}).filter(([k]) => k !== org);
  const all = checks.length ? [...rest, [org, checks] as [string, string[]]] : rest;
  return { ...next, orgChecks: Object.fromEntries(all.slice(-MAX_CHECKLIST_ORGS)) };
}

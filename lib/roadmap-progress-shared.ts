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

/** Merges one roadmap's done list into a person's record. */
export function withDone(prev: RoadmapProgress | null, who: { github: string; name?: string; avatarUrl?: string }, program: string, done: string[], now: Date): RoadmapProgress {
  return {
    github: who.github,
    ...(who.name ? { name: who.name } : prev?.name ? { name: prev.name } : {}),
    ...(who.avatarUrl ? { avatarUrl: who.avatarUrl } : prev?.avatarUrl ? { avatarUrl: prev.avatarUrl } : {}),
    program,
    done: { ...(prev?.done ?? {}), [program]: done },
    updatedAt: now.toISOString(),
  };
}

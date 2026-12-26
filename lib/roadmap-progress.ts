/**
 * lib/roadmap-progress.ts
 *
 * Storage for each student's roadmap progress (rules in
 * lib/roadmap-progress-shared.ts). One key per person, so two people saving
 * at once never overwrite each other, plus an index of who has started, for
 * the admin page. Same shape as lib/org-choices.ts.
 */
import { kvConfigured, kvPipeline, kvRead, kvSet } from './kv';
import { withChecks, withDone, withOrgChecks, type RoadmapProgress } from './roadmap-progress-shared';

export * from './roadmap-progress-shared';

const keyFor = (github: string) => `roadmap:${github.toLowerCase()}`;
const INDEX_KEY = 'roadmap_index';

const isProgress = (v: unknown): v is RoadmapProgress =>
  !!v && typeof v === 'object' && typeof (v as RoadmapProgress).program === 'string' && !!(v as RoadmapProgress).done && typeof (v as RoadmapProgress).done === 'object';

/** A person's progress; `ok: false` means the store did not answer, which is not the same as no progress. */
export async function readProgress(github: string): Promise<{ ok: boolean; progress: RoadmapProgress | null }> {
  const { ok, value } = await kvRead<RoadmapProgress>(keyFor(github));
  return { ok, progress: isProgress(value) ? value : null };
}

async function remember(github: string): Promise<void> {
  const { ok, value } = await kvRead<string[]>(INDEX_KEY);
  // A store that did not answer is never treated as an empty index: the next save adds the name.
  if (!ok) return;
  const list = Array.isArray(value) ? value : [];
  const lower = github.toLowerCase();
  if (!list.includes(lower)) await kvSet(INDEX_KEY, [...list, lower]);
}

type Who = { github: string; name?: string; avatarUrl?: string };
type Saved = { ok: true; progress: RoadmapProgress } | { ok: false };

async function update(who: Who, change: (prev: RoadmapProgress | null) => RoadmapProgress): Promise<Saved> {
  const cur = await readProgress(who.github);
  if (!cur.ok) return { ok: false };
  const progress = change(cur.progress);
  if (!(await kvSet(keyFor(who.github), progress))) return { ok: false };
  await remember(who.github);
  return { ok: true, progress };
}

/** Saves the signed-in person's done steps for one roadmap, and makes it their current roadmap. */
export function saveProgress(who: Who, program: string, done: string[], now = new Date()): Promise<Saved> {
  return update(who, (prev) => withDone(prev, who, program, done, now));
}

/** Saves the personal checkpoints the person ticked. */
export function saveChecks(who: Who, checks: string[], now = new Date()): Promise<Saved> {
  return update(who, (prev) => withChecks(prev, who, checks, now));
}

/** Saves one organisation's checkpoints the person ticked. */
export function saveOrgChecks(who: Who, org: string, checks: string[], now = new Date()): Promise<Saved> {
  return update(who, (prev) => withOrgChecks(prev, who, org, checks, now));
}

/** Many people's progress: one round trip per 500 on the real store, key by key on the disk fallback. */
async function readMany(logins: string[]): Promise<{ ok: boolean; list: Array<RoadmapProgress | null> }> {
  if (!kvConfigured()) {
    const rows = await Promise.all(logins.map((g) => readProgress(g)));
    return { ok: rows.every((r) => r.ok), list: rows.map((r) => r.progress) };
  }
  const list: Array<RoadmapProgress | null> = [];
  for (let i = 0; i < logins.length; i += 500) {
    const { ok, results } = await kvPipeline(logins.slice(i, i + 500).map((g) => ['GET', keyFor(g)]));
    if (!ok) return { ok: false, list: [] };
    for (const raw of results) {
      let v: unknown = null;
      try { v = typeof raw === 'string' ? JSON.parse(raw) : null; } catch { v = null; }
      list.push(isProgress(v) ? v : null);
    }
  }
  return { ok: true, list };
}

/**
 * Everyone who has started, for the admin page. `alsoCheck` is the roster,
 * so a person the shared index missed (two saves in the same instant) still shows.
 */
export async function allProgress(alsoCheck: string[] = []): Promise<{ ok: boolean; all: RoadmapProgress[] }> {
  const { ok, value } = await kvRead<string[]>(INDEX_KEY);
  if (!ok) return { ok: false, all: [] };
  const logins = [...new Set([...(Array.isArray(value) ? value : []), ...alsoCheck].map((g) => g.toLowerCase()))];
  if (logins.length === 0) return { ok: true, all: [] };
  const read = await readMany(logins);
  if (!read.ok) return { ok: false, all: [] };
  return { ok: true, all: read.list.filter((p): p is RoadmapProgress => !!p).sort((a, b) => a.github.localeCompare(b.github)) };
}

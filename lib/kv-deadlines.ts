/**
 * lib/kv-deadlines.ts
 *
 * The programme chips on the right edge of every page, edited from the admin
 * dashboard instead of in code. Seeded once from DEADLINES in lib/deadlines.ts
 * (a confirmed miss only, see lib/kv-seeded.ts); after that the store is the
 * source of truth and the list in code is only the fallback the page shows
 * when the store cannot be read.
 *
 * Every save first copies the whole list into a short history, so a bad edit
 * can be undone from the dashboard.
 */
import { kvGet, kvSet } from './kv';
import { readSeeded, readSeededForWrite } from './kv-seeded';
import { DEADLINES, type Deadline } from './deadlines';

const KEY = 'deadline_chips';
const HISTORY_KEY = 'deadline_chips_history';
const HISTORY_MAX = 20;

export interface ChipSnapshot { savedAt: string; by: string; chips: Deadline[] }

const fromCode = (): Deadline[] => JSON.parse(JSON.stringify(DEADLINES));

/** For the page: never throws; a store outage serves the last list seen, or the code's. */
export async function getDeadlineChips(): Promise<Deadline[]> {
  const { value } = await readSeeded<Deadline[]>(KEY, fromCode);
  return Array.isArray(value) ? value : fromCode();
}

export async function getChipHistory(): Promise<ChipSnapshot[]> {
  const h = await kvGet<ChipSnapshot[]>(HISTORY_KEY);
  return Array.isArray(h) ? h : [];
}

/** Store the new list, keeping the previous one for undo. False if the store refused. */
async function commit(previous: Deadline[], next: Deadline[], by: string): Promise<boolean> {
  const history = await getChipHistory();
  const kept = [{ savedAt: new Date().toISOString(), by, chips: previous }, ...history].slice(0, HISTORY_MAX);
  if (!(await kvSet(HISTORY_KEY, kept))) return false;
  return kvSet(KEY, next);
}

/** Add a chip, or replace the one with the same id (keeping its place). */
export async function saveDeadlineChip(chip: Deadline, by = 'admin'): Promise<boolean> {
  const list = await readSeededForWrite<Deadline[]>(KEY, fromCode, 'The programme chips');
  const i = list.findIndex((d) => d.id === chip.id);
  const next = i === -1 ? [...list, chip] : list.map((d, j) => (j === i ? chip : d));
  return commit(list, next, by);
}

export async function deleteDeadlineChip(id: string, by = 'admin'): Promise<{ ok: boolean; error?: string }> {
  const list = await readSeededForWrite<Deadline[]>(KEY, fromCode, 'The programme chips');
  if (!list.some((d) => d.id === id)) return { ok: false, error: 'No chip with that id.' };
  return (await commit(list, list.filter((d) => d.id !== id), by)) ? { ok: true } : { ok: false, error: 'The store did not accept the change.' };
}

/** Put back the list as it was before the last save. */
export async function undoLastChipSave(): Promise<{ ok: boolean; error?: string; restoredFrom?: string }> {
  await readSeededForWrite<Deadline[]>(KEY, fromCode, 'The programme chips');
  const [last, ...rest] = await getChipHistory();
  if (!last) return { ok: false, error: 'Nothing to undo.' };
  if (!(await kvSet(KEY, last.chips))) return { ok: false, error: 'The store did not accept the change.' };
  await kvSet(HISTORY_KEY, rest);
  return { ok: true, restoredFrom: last.savedAt };
}

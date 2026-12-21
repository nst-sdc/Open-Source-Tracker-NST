/**
 * Slots per year for a GSoC organisation, its repositories and, for an
 * umbrella, its sub-organisations (data/gsoc-slots.json, 2020 onwards).
 * One slot is one accepted project. Pure helpers, shared by the sheet and
 * the tests; the data itself is read on the server (lib/gsoc-slots-data.ts).
 */

export interface SlotRow {
  name: string;
  /** Slots in each year of `GsocSlots.years`, same order. */
  years: number[];
  /** The repository the languages are of ("owner/name"): the row's own, or the one a sub-organisation's projects clearly ran in. */
  repo?: string;
  /** Languages of that repository as GitHub measures them: name and share of bytes (0-100), most first. */
  languages?: Array<[name: string, percent: number]>;
}

export interface OrgSlots {
  /** The organisation's own slots per year; 0 means it was not in GSoC that year. */
  years: number[];
  repos: SlotRow[];
  /** The one repository nearly all its projects ran in, when there is one (never for an umbrella). */
  mainRepo?: string;
  /** The repository most of its located projects ran in (3 or more located), to cross-check a main-repository guess. */
  busiestRepo?: string;
  /** Umbrellas only: where each project was placed, read from its title, abstract and code link. */
  subs?: { rows: SlotRow[]; unplaced: number[]; uncertain: number; notes: string };
}

export interface OrgSlotsDetail extends OrgSlots { /** The calendar years the columns stand for. */ calendar: number[] }

export interface SlotStats { total: number; /** Years with at least one slot. */ active: number; /** total ÷ active, 0 when never active. */ avg: number; first: number | null; last: number | null }

/**
 * The average divides by the years with at least one slot, never by the
 * length of the period: an organisation that joined late or sat a year out
 * is not pulled down by the years it was not there.
 */
export function slotStats(years: ReadonlyArray<number>, calendar: ReadonlyArray<number>): SlotStats {
  let total = 0, active = 0, first: number | null = null, last: number | null = null;
  years.forEach((n, i) => {
    if (n > 0) { total += n; active += 1; first ??= calendar[i]; last = calendar[i]; }
  });
  return { total, active, avg: active ? total / active : 0, first, last };
}

/**
 * How steadily a row has had slots, with recent years counting more: the
 * oldest year of the table weighs 1, the next 2, and so on up to the latest.
 * The weights of the years with at least one slot are added and given as a
 * share of all the weights (0 to 100). Over 2020-2026 a row with slots in
 * 2024, 2025 and 2026 gets (5+6+7)/28 = 64; one with slots in 2020, 2021
 * and 2022 gets (1+2+3)/28 = 21. How many slots a year had does not matter
 * here: that is what the average is for.
 */
export function recentConsistency(years: ReadonlyArray<number>): number {
  let got = 0, all = 0;
  years.forEach((n, i) => { all += i + 1; if (n > 0) got += i + 1; });
  return all ? Math.round((got / all) * 100) : 0;
}

/** Steadiest in recent years first (recentConsistency); equal ones go to the higher average, then more slots. */
export function rankSlotRows<T extends SlotRow>(rows: ReadonlyArray<T>, calendar: ReadonlyArray<number>): Array<T & { stats: SlotStats; consistency: number }> {
  return rows
    .map((r) => ({ ...r, stats: slotStats(r.years, calendar), consistency: recentConsistency(r.years) }))
    .sort((a, b) => b.consistency - a.consistency || b.stats.avg - a.stats.avg || b.stats.total - a.stats.total || a.name.localeCompare(b.name));
}

export type SlotTone = 'steady' | 'new' | 'dropped' | 'gone';

/** How a row stands in the two most recent years: the short label beside it. */
export function slotStatus(years: ReadonlyArray<number>, calendar: ReadonlyArray<number>): { tone: SlotTone; label: string } {
  const n = calendar.length, cur = calendar[n - 1], prev = calendar[n - 2];
  const s = slotStats(years, calendar);
  if (years[n - 1] > 0 && years[n - 2] > 0) return { tone: 'steady', label: `${prev} and ${cur}` };
  if (years[n - 1] > 0) return { tone: 'new', label: s.first === cur ? `first slots in ${cur}` : `back in ${cur}` };
  if (years[n - 2] > 0) return { tone: 'dropped', label: `none in ${cur}` };
  return { tone: 'gone', label: s.first === s.last ? `${s.last} only` : `last slots in ${s.last}` };
}

/** Slots of the organisation no row accounts for, per year (never negative). */
export function unaccounted(org: ReadonlyArray<number>, rows: ReadonlyArray<SlotRow>): number[] {
  return org.map((n, i) => Math.max(0, n - rows.reduce((a, r) => a + (r.years[i] ?? 0), 0)));
}

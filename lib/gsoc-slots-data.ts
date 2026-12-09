import gsocSlotsJson from '@/data/gsoc-slots.json';
import type { OrgSlots, OrgSlotsDetail } from './gsoc-slots';

const DATA = gsocSlotsJson as unknown as { years: number[]; builtAt: string; orgs: Record<string, OrgSlots> };

/** One organisation's slots by GSoC slug, or null when it is not in the file (not in the latest GSoC). */
export function orgSlots(slug: string): OrgSlotsDetail | null {
  const o = Object.hasOwn(DATA.orgs, slug) ? DATA.orgs[slug] : undefined;
  return o ? { ...o, calendar: DATA.years } : null;
}

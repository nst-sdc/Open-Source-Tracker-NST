import gsocSlotsJson from '@/data/gsoc-slots.json';
import subLanguagesJson from '@/data/suborg-languages.json';
import type { OrgSlots, OrgSlotsDetail } from './gsoc-slots';

const DATA = gsocSlotsJson as unknown as { years: number[]; builtAt: string; orgs: Record<string, OrgSlots> };

/** Languages per sub-organisation repository, measured on GitHub (scripts/build-suborg-languages.py). */
const SUB_LANGUAGES = (subLanguagesJson as unknown as { repos: Record<string, { repo: string; languages: Array<[string, number]> }> }).repos;

/**
 * One organisation's slots by GSoC slug, or null when it is not in the file
 * (not in the latest GSoC). A sub-organisation row carries languages only
 * when it names one repository and GitHub has language data for it.
 */
export function orgSlots(slug: string): OrgSlotsDetail | null {
  const o = Object.hasOwn(DATA.orgs, slug) ? DATA.orgs[slug] : undefined;
  if (!o) return null;
  const subs = o.subs && {
    ...o.subs,
    rows: o.subs.rows.map((r) => {
      const hit = r.repo && Object.hasOwn(SUB_LANGUAGES, r.repo) ? SUB_LANGUAGES[r.repo] : undefined;
      return hit ? { ...r, repo: hit.repo, languages: hit.languages } : { name: r.name, years: r.years };
    }),
  };
  return { ...o, ...(subs ? { subs } : {}), calendar: DATA.years };
}

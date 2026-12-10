import gsocSlotsJson from '@/data/gsoc-slots.json';
import repoLanguagesJson from '@/data/repo-languages.json';
import type { OrgSlots, OrgSlotsDetail, SlotRow } from './gsoc-slots';

const DATA = gsocSlotsJson as unknown as { years: number[]; builtAt: string; orgs: Record<string, OrgSlots> };

/** Languages per repository, measured on GitHub (scripts/build-repo-languages.py), by lower-case "owner/name". */
const REPO_LANGUAGES = (repoLanguagesJson as unknown as { repos: Record<string, { repo: string; languages: Array<[string, number]> }> }).repos;

function measured(repo: string | undefined) {
  const key = repo?.toLowerCase();
  return key && Object.hasOwn(REPO_LANGUAGES, key) ? REPO_LANGUAGES[key] : undefined;
}

/**
 * One organisation's slots by GSoC slug, or null when it is not in the file
 * (not in the latest GSoC). A repository row carries that repository's
 * languages when GitHub has them; a sub-organisation row only when it names
 * one repository. The shares are always of one repository, never a mix.
 */
export function orgSlots(slug: string): OrgSlotsDetail | null {
  const o = Object.hasOwn(DATA.orgs, slug) ? DATA.orgs[slug] : undefined;
  if (!o) return null;
  const repos: SlotRow[] = o.repos.map((r) => {
    const hit = measured(r.name);
    return hit ? { ...r, repo: hit.repo, languages: hit.languages } : r;
  });
  const subs = o.subs && {
    ...o.subs,
    rows: o.subs.rows.map((r): SlotRow => {
      const hit = measured(r.repo);
      return hit ? { ...r, repo: hit.repo, languages: hit.languages } : { name: r.name, years: r.years };
    }),
  };
  return { ...o, repos, ...(subs ? { subs } : {}), calendar: DATA.years };
}

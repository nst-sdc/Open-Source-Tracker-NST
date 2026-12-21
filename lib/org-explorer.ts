/**
 * lib/org-explorer.ts
 *
 * The organisations page: every organisation our students have merged into
 * (the org index) and every organisation on a programme list (GSoC, LFX,
 * CNCF, Eclipse, NumFOCUS, Apache, foundations, NST-vouched), as cards with
 * how many of our contributors each has, their merged PRs there, and the
 * programmes the organisation belongs to. Metadata (name, description,
 * avatar) comes from the org cache, filled by GitHub's API as owners are
 * classified; an organisation not yet in it still gets GitHub's avatar by
 * login. Pure aggregation here; the page reads the stores.
 */
import programOrgs from '@/data/program-orgs.json';
import explorerPrograms from '@/data/explorer-programs.json';
import gsocOrgsJson from '@/data/gsoc-orgs.json';
import lfxOrgsJson from '@/data/lfx-orgs.json';
import sobOrgsJson from '@/data/sob-orgs.json';
import { busiestRepo, type OrgIndex } from './org-index';
import { PROGRAM_FILTERS, type ProgramKey, type OrgCard, type OrgExplorerData, type GsocOrg, type LfxHistory, type ProgramHistory } from './org-explorer-types';

export { PROGRAM_FILTERS, type ProgramKey, type OrgCard, type OrgExplorerData, type GsocOrg } from './org-explorer-types';
import { umbrellaMembers, type UmbrellaDetail, type UmbrellaParent } from './org-explorer-types';
import gsocUmbrellasJson from '../data/gsoc-umbrellas.json';
import { orgSlots } from './gsoc-slots-data';

/** What each umbrella's ideas lists and project code links say, by dataset slug. */
export const GSOC_UMBRELLAS: Readonly<Record<string, UmbrellaDetail>> = gsocUmbrellasJson as unknown as Record<string, UmbrellaDetail>;

/** The GSoC dataset (2016–2026), one record per organisation. */
export const GSOC_ORGS: ReadonlyArray<GsocOrg> = gsocOrgsJson as GsocOrg[];

/** Dataset record by lower-case GitHub login, for organisations that have one;
 *  when several records share a login the one with most projects stands for it. */
const GSOC_BY_LOGIN: ReadonlyMap<string, GsocOrg> = new Map(
  [...GSOC_ORGS].filter((o) => o.github).sort((a, b) => a.projects - b.projects).map((o) => [o.github!.toLowerCase(), o]),
);

/** Umbrellas whose whole membership the explorer lists under a programme filter. */
const UMBRELLA_PROGRAM: Record<string, ProgramKey> = { numfocus: 'numfocus', cncf: 'cncf', 'eclipse-foundation': 'eclipse' };

/** Is the GitHub owner the sub-organisation the ideas list names, or just the
 *  organisation that hosts its repository? 'pvlib/pvlib-python' is pvlib and
 *  'stan-dev/stan' is Stan; 'pytorch/ignite' listed as pytorch-ignite is not
 *  PyTorch, 'intel/cve-bin-tool' is not Intel, 'weecology/retriever' listed as
 *  Data Retriever is not weecology. Whole words of the name against the owner,
 *  and a name that names the repository points at the repository. */
function ownerNamedLike(name: string, owner: string, repo?: string): boolean {
  const join = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
  const ownerJ = join(owner);
  const nameJ = join(name);
  if (ownerJ === nameJ || ownerJ.includes(nameJ)) return true;
  if (repo && join(repo) !== ownerJ && nameJ.includes(join(repo))) return false;
  const words = owner.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const tokens = name.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 3 && !['project', 'foundation'].includes(t));
  return (ownerJ.length >= 4 && nameJ.includes(ownerJ)) || tokens.some((t) => words.includes(t));
}

/** The other direction: for every sub-organisation with a GitHub login
 *  (lower-case), the umbrellas whose ideas lists named it and whose GSoC
 *  projects its code hosted, most projects first. */
const GSOC_VIA_BY_LOGIN: ReadonlyMap<string, { login: string; parents: UmbrellaParent[] }> = (() => {
  const out = new Map<string, { login: string; parents: Map<string, UmbrellaParent> }>();
  const parentFor = (slug: string, detail: UmbrellaDetail, login: string) => {
    const lower = login.toLowerCase();
    const e = out.get(lower) ?? { login, parents: new Map<string, UmbrellaParent>() };
    const p = e.parents.get(slug) ?? { slug, name: detail.name, ...(detail.github ? { login: detail.github } : {}), listed: [], years: [], projects: 0, projectsByYear: {}, repos: detail.memberRepos?.[login] ?? {} };
    e.parents.set(slug, p);
    out.set(lower, e);
    return p;
  };
  for (const [slug, detail] of Object.entries(GSOC_UMBRELLAS)) {
    const self = detail.github?.toLowerCase();
    for (const [year, counts] of Object.entries(detail.membersByYear)) {
      for (const [login, n] of Object.entries(counts)) {
        // A link into the umbrella's own account is not a member project.
        if (login.toLowerCase() === self) continue;
        const p = parentFor(slug, detail, login);
        p.years.push(Number(year));
        p.projects += n;
        p.projectsByYear[year] = (p.projectsByYear[year] ?? 0) + n;
      }
    }
    for (const [year, subs] of Object.entries(detail.subOrgsByYear)) {
      for (const s of subs) {
        const [owner, repo] = s.github?.split('/') ?? [];
        // Apache's sub-projects are repositories under apache itself: no card of their own.
        if (!owner || owner.toLowerCase() === self) continue;
        // A repository inside a bigger organisation (pytorch/ignite under NumFOCUS,
        // intel/cve-bin-tool under the PSF) does not put that organisation under
        // the umbrella: only an owner named like the sub-organisation is.
        if (repo && !ownerNamedLike(s.name, owner, repo)) continue;
        parentFor(slug, detail, owner).listed.push(Number(year));
      }
    }
  }
  const uniq = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);
  return new Map([...out].map(([lower, e]) => [lower, {
    login: e.login,
    parents: [...e.parents.values()].map((p) => ({ ...p, years: uniq(p.years), listed: uniq(p.listed) })).sort((a, b) => b.projects - a.projects || b.listed.length - a.listed.length || a.name.localeCompare(b.name)),
  }]));
})();

function umbrellaOf(o: GsocOrg): OrgCard['umbrella'] | undefined {
  const detail = o.umbrella ? GSOC_UMBRELLAS[o.slug] : undefined;
  if (!detail) return undefined;
  const program = UMBRELLA_PROGRAM[o.slug];
  const years = Object.keys(detail.subOrgsByYear).map(Number);
  const latestYear = years.length ? Math.max(...years) : undefined;
  return {
    members: umbrellaMembers(detail).length,
    subOrgs: latestYear ? detail.subOrgsByYear[String(latestYear)].length : 0,
    ...(latestYear ? { latestYear } : {}),
    ...(program ? { program } : {}),
  };
}

/** Lower-case GitHub logins of the GSoC umbrella organisations: their own
 *  repositories say nothing about the code their mentees write, so they
 *  are not measured for languages. */
export const UMBRELLA_LOGINS: ReadonlySet<string> = new Set(GSOC_ORGS.filter((o) => (o.umbrella || orgSlots(o.slug)?.subs) && o.github).map((o) => o.github!.toLowerCase()));

/** The umbrella record of a login: a login can have several dataset records
 *  (Apache has three) and only one of them carries the umbrella detail. */
const UMBRELLA_RECORD_BY_LOGIN: ReadonlyMap<string, GsocOrg> = new Map(
  GSOC_ORGS.filter((o) => o.github && umbrellaOf(o)).map((o) => [o.github!.toLowerCase(), o]),
);

/** Lower-case login -> the repository most of its located GSoC projects ran
 *  in. A main repository picked from the account's stars that is not this
 *  one is not trusted (OpenELIS's starred repository is its old code base). */
export const BUSIEST_REPO_BY_LOGIN: ReadonlyMap<string, string> = new Map(
  GSOC_ORGS.flatMap((o): Array<[string, string]> => {
    const repo = o.github ? orgSlots(o.slug)?.busiestRepo : undefined;
    return repo ? [[o.github!.toLowerCase(), repo]] : [];
  }),
);

/** Lower-case login -> the one repository its GSoC projects run in
 *  (data/gsoc-slots.json): its languages are measured there, not across
 *  whatever else the account holds. */
export const MAIN_REPO_BY_LOGIN: ReadonlyMap<string, string> = new Map(
  GSOC_ORGS.flatMap((o): Array<[string, string]> => {
    const repo = o.github && !UMBRELLA_LOGINS.has(o.github.toLowerCase()) ? orgSlots(o.slug)?.mainRepo : undefined;
    return repo ? [[o.github!.toLowerCase(), repo]] : [];
  }),
);

/** Projects per year summed over every record of a login. */
const GSOC_SLOTS_BY_LOGIN: ReadonlyMap<string, Record<string, number>> = (() => {
  const out = new Map<string, Record<string, number>>();
  for (const o of GSOC_ORGS) {
    if (!o.github) continue;
    const key = o.github.toLowerCase();
    const acc = out.get(key) ?? {};
    for (const [y, n] of Object.entries(o.projectsByYear)) acc[y] = (acc[y] ?? 0) + n;
    out.set(key, acc);
  }
  return out;
})();

/** Official GSoC organisations per year behind one login (two where two listed organisations share an account). */
const GSOC_ORGS_BY_LOGIN: ReadonlyMap<string, Record<string, number>> = (() => {
  const out = new Map<string, Record<string, number>>();
  for (const o of GSOC_ORGS) {
    if (!o.github) continue;
    const acc = out.get(o.github.toLowerCase()) ?? {};
    for (const y of o.years) acc[String(y)] = (acc[String(y)] ?? 0) + 1;
    out.set(o.github.toLowerCase(), acc);
  }
  return out;
})();

/** Which record holds each year of a login; with several records for one
 *  year (Apache and Apache DataFusion in 2025) the one with more projects. */
const GSOC_SLUG_BY_YEAR: ReadonlyMap<string, Record<string, string>> = (() => {
  const out = new Map<string, Record<string, string>>();
  const best = new Map<string, Record<string, number>>();
  for (const o of GSOC_ORGS) {
    if (!o.github) continue;
    const key = o.github.toLowerCase();
    const slugs = out.get(key) ?? {};
    const counts = best.get(key) ?? {};
    for (const y of o.years) {
      const n = o.projectsByYear[String(y)] ?? 0;
      if (slugs[y] === undefined || n > (counts[y] ?? -1)) { slugs[y] = o.slug; counts[y] = n; }
    }
    out.set(key, slugs);
    best.set(key, counts);
  }
  return out;
})();

/** Summer of Bitcoin: funded projects per organisation and year, and the totals the programme states for each year. */
export const SOB = sobOrgsJson as unknown as {
  totals: Record<string, { projects: number; orgs: number; listed: number | null; source: string }>;
  orgs: Array<{ login: string; names: string[]; projects: number; years: number[]; projectsByYear: Record<string, number> }>;
  unmapped: Array<{ name: string; projectsByYear: Record<string, number> }>;
};
const SOB_BY_LOGIN: ReadonlyMap<string, ProgramHistory> = new Map(SOB.orgs.map((o) => [o.login.toLowerCase(), { years: o.years, projects: o.projects, projectsByYear: o.projectsByYear }]));

/** LFX Mentorship history (the LFX Mentorship site's programme list; scripts/build-lfx-orgs.py) by lower-case login. */
export const LFX_ORGS: ReadonlyArray<LfxHistory & { login: string }> = lfxOrgsJson as unknown as Array<LfxHistory & { login: string }>;
// Website cards (projects outside GitHub) are keyed apart, so a GitHub account of the same name never picks them up.
const LFX_BY_LOGIN: ReadonlyMap<string, LfxHistory> = new Map(LFX_ORGS.filter((o) => !o.site).map(({ login, ...h }) => [login.toLowerCase(), h]));
import type { OrgCacheMap } from './org-cache';
import type { RepoCacheMap } from './repo-cache';

/** Which programme filter each section of the data files feeds, and the tag
 *  it shows. GSoC sections are per year (`gsoc2024`) and resolve by pattern. */
const SECTION_TO_PROGRAM: Record<string, { key: ProgramKey; tag: string }> = {
  gsoc: { key: 'gsoc', tag: 'GSoC' },
  'gsoc-archive': { key: 'gsoc', tag: 'GSoC' },
  lfx: { key: 'lfx', tag: 'LFX' },
  cncf: { key: 'cncf', tag: 'CNCF' },
  eclipse: { key: 'eclipse', tag: 'Eclipse' },
  numfocus: { key: 'numfocus', tag: 'NumFOCUS' },
  apache: { key: 'apache', tag: 'Apache' },
  foundations: { key: 'foundations', tag: 'Foundation' },
  // data/explorer-programs.json (labels only, never the gate)
  sok: { key: 'sok', tag: 'Season of KDE' },
  'summer-of-bitcoin': { key: 'sob', tag: 'Summer of Bitcoin' },
  lfdt: { key: 'lfdt', tag: 'LFDT' },
  outreachy: { key: 'outreachy', tag: 'Outreachy' },
  esoc: { key: 'esoc', tag: 'ESoC' },
  codeheat: { key: 'codeheat', tag: 'Codeheat' },
  ospp: { key: 'ospp', tag: 'OSPP' },
};

/** The first sentence or so of a dataset description, for the card. */
function shortText(text: string | undefined, max = 220): string | undefined {
  if (!text) return undefined;
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf(' '));
  return `${cut.slice(0, end > 80 ? end : max).trimEnd()}…`;
}

/** Programme membership of every listed organisation, keyed by lower-case login. */
export interface Membership { login: string; programs: Set<ProgramKey>; tags: Set<string>; years: Set<number> }

export function programMembership(vouched: ReadonlyArray<string> = []): Map<string, Membership> {
  const out = new Map<string, Membership>();
  const add = (login: string, key: ProgramKey, tag: string, year?: number) => {
    const lower = login.toLowerCase();
    const e = out.get(lower) ?? { login, programs: new Set<ProgramKey>(), tags: new Set<string>(), years: new Set<number>() };
    e.programs.add(key);
    e.tags.add(tag);
    if (year) e.years.add(year);
    out.set(lower, e);
  };
  for (const source of [programOrgs, explorerPrograms] as Array<Record<string, unknown>>) {
    for (const [section, logins] of Object.entries(source)) {
      // GSoC and LFX membership come from the programmes' own records below, never from a hand-kept list:
      // those lists tagged organisations with years and programmes the official sites do not confirm.
      if (/^gsoc(\d{4})$/.test(section) || section === 'gsoc' || section === 'gsoc-archive' || section === 'lfx') continue;
      const m = SECTION_TO_PROGRAM[section];
      if (!m || !Array.isArray(logins)) continue;
      for (const login of logins as string[]) add(login, m.key, m.tag);
    }
  }
  // GSoC: every organisation of the official lists, with the years it was on them.
  for (const o of GSOC_ORGS) if (o.github) for (const y of o.years) add(o.github, 'gsoc', 'GSoC', y);
  // LFX: every organisation the LFX Mentorship site lists a programme for.
  for (const o of LFX_ORGS) if (!o.site) add(o.login, 'lfx', 'LFX');
  // Summer of Bitcoin: every organisation with a funded project on its past-year pages, besides the current list.
  for (const o of SOB.orgs) add(o.login, 'sob', 'Summer of Bitcoin');
  for (const login of vouched) add(login, 'vouched', 'NST vouched');
  return out;
}

export function buildOrgExplorer(input: {
  index: OrgIndex;
  orgCache: OrgCacheMap;
  /** The repo cache: an organisation whose repos are all excluded by the gate
   *  (practice grounds, NST's own, peers' projects) is not a place to
   *  contribute and stays off the page however many merges it has. */
  repoCache?: RepoCacheMap;
  vouched?: ReadonlyArray<string>;
  /** Roster logins (lower) so contributors who left the roster do not count. */
  roster?: ReadonlySet<string>;
  now?: Date;
}): OrgExplorerData {
  const membership = programMembership(input.vouched ?? []);
  const cards = new Map<string, OrgCard>();

  const cardFor = (login: string): OrgCard => {
    const lower = login.toLowerCase();
    const existing = cards.get(lower);
    if (existing) return existing;
    const meta = input.orgCache[lower];
    const member = membership.get(lower);
    const gsoc = GSOC_BY_LOGIN.get(lower);
    const via = GSOC_VIA_BY_LOGIN.get(lower);
    const display = meta?.login ?? member?.login ?? gsoc?.github ?? via?.login ?? login;
    const years = new Set<number>([...(member?.years ?? []), ...(gsoc?.years ?? []), ...Object.keys(GSOC_SLOTS_BY_LOGIN.get(lower) ?? {}).map(Number), ...(via?.parents ?? []).flatMap((p) => p.years)]);
    const card: OrgCard = {
      login: display,
      // GitHub's profile first; the GSoC dataset fills in for organisations the classifier has not reached.
      name: meta?.name || gsoc?.name || display,
      // The card shows two lines; the sheet reads the full text from the dataset.
      description: meta?.description || shortText(gsoc?.description) || undefined,
      avatarUrl: meta?.avatarUrl || `https://github.com/${display}.png?size=96`,
      url: `https://github.com/${display}`,
      contributors: 0,
      mergedPRs: 0,
      top: [],
      people: [],
      programs: member ? [...member.programs] : [],
      tags: member ? [...member.tags] : [],
    };
    if (years.size) card.years = [...years].sort((a, b) => a - b);
    if (gsoc) card.gsocSlug = gsoc.slug;
    const umbrellaRecord = UMBRELLA_RECORD_BY_LOGIN.get(lower);
    const umbrella = umbrellaRecord ? umbrellaOf(umbrellaRecord) : undefined;
    if (umbrella) card.umbrella = umbrellaRecord!.slug === gsoc?.slug ? umbrella : { ...umbrella, slug: umbrellaRecord!.slug };
    else if (UMBRELLA_LOGINS.has(lower)) card.mixedStack = true;
    const slots = GSOC_SLOTS_BY_LOGIN.get(lower);
    if (slots && Object.keys(slots).length) card.gsocSlots = slots;
    const listed = GSOC_ORGS_BY_LOGIN.get(lower);
    if (listed) card.gsocOrgsByYear = listed;
    const slugByYear = GSOC_SLUG_BY_YEAR.get(lower);
    if (slugByYear && Object.keys(slugByYear).length) card.gsocSlugByYear = slugByYear;
    if (via) {
      // A sub-organisation took part in GSoC through its umbrella: it is a GSoC
      // organisation here too, with the umbrella's slots that went to it.
      card.via = via.parents;
      if (!card.programs.includes('gsoc')) card.programs.push('gsoc');
      if (!card.tags.includes('GSoC')) card.tags.push('GSoC');
      if (!card.gsocSlots) {
        const acc: Record<string, number> = {};
        for (const p of via.parents) for (const [y, n] of Object.entries(p.projectsByYear)) acc[y] = (acc[y] ?? 0) + n;
        if (Object.keys(acc).length) card.gsocSlots = acc;
      }
    }
    const lfx = LFX_BY_LOGIN.get(lower);
    if (lfx) card.lfx = lfx;
    const sob = SOB_BY_LOGIN.get(lower);
    if (sob) card.sob = sob;
    cards.set(lower, card);
    return card;
  };

  // Owners with at least one repo the gate counts; an owner seen only through
  // excluded repos is left out. Owners the repo cache has never seen pass.
  const counted = new Set<string>();
  const seen = new Set<string>();
  for (const [full, entry] of Object.entries(input.repoCache ?? {})) {
    const owner = full.split('/')[0]?.toLowerCase();
    if (!owner) continue;
    seen.add(owner);
    if (entry.valid) counted.add(owner);
  }

  // Organisations our students merged into, with the counts.
  for (const [key, entry] of Object.entries(input.index)) {
    const lower = (entry.login || key).toLowerCase();
    const meta = input.orgCache[lower];
    // The index also holds personal accounts students merged into; only
    // organisations belong on this page. Unknown owners are kept: most are
    // organisations the classifier has not reached.
    if (meta && !meta.isOrganization) continue;
    if (seen.has(lower) && !counted.has(lower)) continue;
    const card = cardFor(entry.login || key);
    const people = Object.entries(entry.contributors).filter(([login, merged]) => merged > 0 && (!input.roster || input.roster.has(login.toLowerCase())));
    card.contributors = people.length;
    card.mergedPRs = people.reduce((a, [, n]) => a + n, 0);
    card.top = people.sort((a, b) => b[1] - a[1]).slice(0, 3).map(([login, merged]) => ({ login, merged }));
    card.people = people.map(([login]) => login.toLowerCase());
    const busiest = busiestRepo(entry);
    if (busiest) card.topRepo = busiest;
  }
  // Programme organisations nobody has merged into yet: still worth exploring.
  for (const [lower, m] of membership) if (!cards.has(lower)) cardFor(m.login);
  // Member projects of GSoC umbrellas, by the projects' code links.
  for (const [lower, v] of GSOC_VIA_BY_LOGIN) if (!cards.has(lower)) cardFor(v.login);
  // GSoC organisations without a GitHub organisation (GNU Mailman, Netfilter, …):
  // listed all the same, pointing at their website.
  for (const o of GSOC_ORGS) {
    if (o.github) continue;
    const key = `gsoc:${o.slug}`;
    if (cards.has(key)) continue;
    cards.set(key, {
      login: o.slug,
      name: o.name,
      description: shortText(o.description) || undefined,
      avatarUrl: o.image ?? '',
      url: o.url ?? `https://www.gsocorganizations.dev/organization/${o.slug}/`,
      contributors: 0,
      mergedPRs: 0,
      top: [],
      people: [],
      programs: ['gsoc'],
      tags: ['GSoC'],
      years: [...o.years],
      gsocSlug: o.slug,
      gsocSlots: { ...o.projectsByYear },
      gsocOrgsByYear: Object.fromEntries(o.years.map((y) => [String(y), 1])),
      site: true,
      ...(umbrellaOf(o) ? { umbrella: umbrellaOf(o) } : orgSlots(o.slug)?.subs ? { mixedStack: true } : {}),
    });
  }

  // LFX projects kept outside GitHub (Linux kernel, ONAP, ...): listed all the same, pointing at their website.
  for (const { login, ...o } of LFX_ORGS) {
    if (!o.site) continue;
    const key = `lfx:${login.toLowerCase()}`;
    if (cards.has(key)) continue;
    cards.set(key, {
      login,
      name: o.site.name,
      avatarUrl: o.logo ?? '',
      url: o.site.url,
      contributors: 0,
      mergedPRs: 0,
      top: [],
      people: [],
      programs: ['lfx'],
      tags: ['LFX'],
      lfx: o,
      site: true,
    });
  }

  const list = [...cards.values()]
    .filter((c) => c.contributors > 0 || c.programs.length > 0)
    .sort((a, b) => b.contributors - a.contributors || b.mergedPRs - a.mergedPRs || a.login.localeCompare(b.login));

  const counts = {} as OrgExplorerData['counts'];
  const tally = (key: ProgramKey | 'all', pick: (c: OrgCard) => boolean) => {
    const sel = list.filter(pick);
    counts[key] = { orgs: sel.length, withContributors: sel.filter((c) => c.contributors > 0).length, contributors: new Set(sel.flatMap((c) => c.people)).size };
  };
  tally('all', () => true);
  for (const f of PROGRAM_FILTERS) tally(f.key, (c) => c.programs.includes(f.key));

  const sobTotals = Object.fromEntries(Object.entries(SOB.totals).map(([y, t]) => [y, { projects: t.projects, orgs: t.orgs }]));
  return { cards: list, counts, generatedAt: (input.now ?? new Date()).toISOString(), sobTotals };
}

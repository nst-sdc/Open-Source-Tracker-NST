'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { PROGRAM_FILTERS, type GsocOrg, type OrgCard, type OrgExplorerData, type ProgramKey } from '@/lib/org-explorer-types';
import {
  AUTO_SORT, EMPTY_FACETS, NO_LANGS, activeFacetCount, sortsFor, effectiveSort, rankLanguages, facetsOf, filterCards, filtersToParams, langsOf, parseFilters, sortCards, tallyOf, toggleIn, yearsOf,
  type ExplorerFilters, type GsocMap, type LangMap, type SortKey,
} from '@/lib/org-explorer-filter';
import type { OrgLanguageMap } from '@/lib/org-languages-shared';
import { OrgCardView } from './OrgCardView';
import { OrgSheet, PENDING_CHOICE_KEY } from './OrgSheet';
import { useMyOrgs } from './useMyOrgs';
import { FacetPanel } from './Facets';
import { ThemesView } from './ThemesView';
import { THEME_KEYS, type ThemeKey } from '@/lib/org-themes';
import { EmptyEye } from '../components/EmptyEye';
import { SearchEye } from '../components/SearchEye';

const PAGE = 48;
const PROGRAM_KEYS: ReadonlySet<string> = new Set(PROGRAM_FILTERS.map((f) => f.key));
/** Programme chips with fewer organisations than this stay hidden (still reachable by URL). */
const MIN_CHIP_ORGS = 5;
/** The programmes offered as chips for now. The others keep their data and their tag on the cards, and open by URL (?program=cncf). */
const CHIP_PROGRAMS: ReadonlySet<string> = new Set(['all', 'gsoc', 'lfx', 'sob', 'esoc']);
const EMPTY: GsocMap = new Map();

/** Mirror the selection into the address bar without a server round trip:
 *  the native history API is integrated with Next's router. */
function syncUrl(f: ExplorerFilters, view?: { themes: boolean; theme: ThemeKey | null }) {
  const q = filtersToParams(f);
  // The themes view keeps its own two parameters beside the filters.
  const cur = new URLSearchParams(window.location.search);
  const themes = view ? view.themes : cur.get('view') === 'themes';
  const theme = view ? view.theme : cur.get('theme');
  if (themes) { q.set('view', 'themes'); if (theme) q.set('theme', theme); }
  const qs = q.toString();
  window.history.replaceState(null, '', qs ? `?${qs}` : window.location.pathname);
}

export function OrgExplorer({ data }: { data: OrgExplorerData }) {
  const params = useSearchParams();
  // The URL is the source of truth for the selection, so any view can be shared.
  const [filters, setFilters] = useState<ExplorerFilters>(() => parseFilters(new URLSearchParams(params.toString()), PROGRAM_KEYS));
  const [limit, setLimit] = useState(PAGE);
  const [gsoc, setGsoc] = useState<GsocMap>(EMPTY);
  const [langs, setLangs] = useState<LangMap>(NO_LANGS);
  const [loading, setLoading] = useState(true);
  const [openLogin, setOpenLogin] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [themes, setThemes] = useState(() => params.get('view') === 'themes');
  const [theme, setTheme] = useState<ThemeKey | null>(() => { const t = params.get('theme'); return t && THEME_KEYS.has(t) ? (t as ThemeKey) : null; });
  const showThemes = (on: boolean, k: ThemeKey | null = null) => { setThemes(on); setTheme(k); syncUrl(filters, { themes: on, theme: k }); };
  const mine = useMyOrgs();

  useEffect(() => {
    const ctrl = new AbortController();
    fetch('/api/gsoc-orgs', { signal: ctrl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<GsocOrg[]>) : Promise.reject(new Error(String(r.status)))))
      .then((list) => { setGsoc(new Map(list.map((o) => [o.slug, o]))); setLoading(false); })
      .catch(() => { if (!ctrl.signal.aborted) setLoading(false); });
    // What GitHub says each organisation's code is written in; filled in by the refresh tick.
    fetch('/api/org-languages', { signal: ctrl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<OrgLanguageMap>) : Promise.reject(new Error(String(r.status)))))
      .then((map) => setLangs(map))
      .catch(() => {});
    return () => ctrl.abort();
  }, []);

  // Back from signing in to add an organisation: open it again and finish the add the visitor asked for.
  const { signedIn: mineSignedIn, onRoster: mineOnRoster, add: mineAdd, has: mineHas } = mine;
  useEffect(() => {
    if (mineSignedIn === null) return;
    let pending: string | null = null;
    try { pending = window.sessionStorage.getItem(PENDING_CHOICE_KEY); if (pending) window.sessionStorage.removeItem(PENDING_CHOICE_KEY); } catch { /* nothing remembered */ }
    if (!pending || !mineSignedIn) return;
    const card = data.cards.find((c) => c.login.toLowerCase() === pending!.toLowerCase());
    if (!card) return;
    queueMicrotask(() => setOpenLogin(card.login));
    // Someone not on the roster sees why they cannot add, in the sheet that just opened.
    if (mineOnRoster && !mineHas(card.login)) void mineAdd(card.login);
    // Runs once, when the sign-in state is first known.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mineSignedIn]);

  // The next state is computed in the handler and the URL synced there, never
  // inside a state updater, which React runs during render.
  const apply = useCallback((next: ExplorerFilters) => {
    setFilters(next);
    setLimit(PAGE);
    syncUrl(next);
  }, []);

  const update = useCallback((patch: Partial<ExplorerFilters>) => {
    apply({ ...filters, ...patch });
  }, [apply, filters]);

  const toggle = useCallback((kind: 'years' | 'terms' | 'categories' | 'techs' | 'topics' | 'langs', value: string | number) => {
    apply(kind === 'years' || kind === 'terms'
      ? { ...filters, [kind]: toggleIn(filters[kind], Number(value)) }
      // Picking a language asks "who writes it most": drop any earlier order so its share of the code ranks the list.
      : { ...filters, [kind]: toggleIn(filters[kind] as string[], String(value)), ...(kind === 'langs' && !filters.langs.includes(String(value)) ? { sort: AUTO_SORT } : {}) });
  }, [apply, filters]);

  // Facet counts ignore the facets themselves so each option shows what it would keep.
  const base = useMemo(() => filterCards(data.cards, gsoc, { ...filters, ...EMPTY_FACETS }, langs), [data.cards, gsoc, filters, langs]);
  const facets = useMemo(() => facetsOf(base, gsoc, langs, filters.program), [base, gsoc, langs, filters.program]);
  // Every language GitHub measured somewhere, by lower-case name: a search or technology filter that names one ranks by its share of the code.
  const knownLangs = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of Object.values(langs)) for (const [name] of p.languages) m.set(name.toLowerCase(), name);
    return m;
  }, [langs]);
  const ranked = useMemo(() => rankLanguages(filters, knownLangs), [filters, knownLangs]);
  const sort = effectiveSort(filters, ranked);
  const shown = useMemo(() => sortCards(filterCards(data.cards, gsoc, filters, langs), gsoc, sort, langs, ranked, filters.program), [data.cards, gsoc, filters, langs, sort, ranked]);
  const measured = useMemo(() => Object.keys(langs).length, [langs]);

  const visible = shown.slice(0, limit);
  const totalContributors = new Set(shown.flatMap((c) => c.people)).size;
  const withOurs = shown.filter((c) => c.contributors > 0).length;
  // The programme's own figure for the one selected year, to set beside what the list can show.
  const sobOfficial = filters.program === 'sob' && filters.years.length === 1 ? data.sobTotals[String(filters.years[0])] : undefined;
  const tally = useMemo(() => tallyOf(shown, filters.years, filters.program, filters.terms), [shown, filters.years, filters.program, filters.terms]);
  const current = filters.program === 'all' ? null : PROGRAM_FILTERS.find((f) => f.key === filters.program) ?? null;
  // Every programme gets the language facets; the history facets appear per programme inside the panel.
  const showFacets = true;
  const open = openLogin ? data.cards.find((c) => c.login === openLogin) ?? null : null;
  // From one sheet to another (an umbrella to a member and back), by login in any case.
  const openByLogin = (login: string) => {
    const hit = data.cards.find((c) => c.login.toLowerCase() === login.toLowerCase());
    if (hit) setOpenLogin(hit.login);
    return !!hit;
  };
  const facetCount = activeFacetCount(filters);
  const renderCard = (c: OrgCard) => (
    <OrgCardView card={c} meta={c.gsocSlug ? gsoc.get(c.gsocSlug) : undefined} years={yearsOf(c, gsoc, filters.program)} program={filters.program} profile={langsOf(c, langs)} picked={filters.langs}
      onOpen={() => setOpenLogin(c.login)} onPickTech={(t) => { if (!filters.techs.includes(t)) toggle('techs', t); }} onPickLang={(l) => { if (!filters.langs.includes(l)) toggle('langs', l); }} />
  );

  const pickFromSheet = (kind: 'tech' | 'topic' | 'category' | 'lang', value: string) => {
    setOpenLogin(null);
    const key = kind === 'tech' ? 'techs' : kind === 'topic' ? 'topics' : kind === 'lang' ? 'langs' : 'categories';
    if (!(filters[key] as string[]).includes(value)) toggle(key, value);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const chips: Array<{ label: string; clear: () => void }> = [
    ...filters.langs.map((v) => ({ label: `${v} code`, clear: () => toggle('langs', v) })),
    ...filters.years.map((y) => ({ label: `${filters.program === 'lfx' ? 'LFX' : filters.program === 'gsoc' ? 'GSoC' : filters.program === 'sob' ? 'SoB' : 'Year'} ${y}`, clear: () => toggle('years', y) })),
    ...filters.terms.map((t) => ({ label: `LFX Term ${t}`, clear: () => toggle('terms', t) })),
    ...filters.categories.map((v) => ({ label: v, clear: () => toggle('categories', v) })),
    ...filters.techs.map((v) => ({ label: v, clear: () => toggle('techs', v) })),
    ...filters.topics.map((v) => ({ label: v, clear: () => toggle('topics', v) })),
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 pb-20 space-y-5">
      {/* All organisations, or GSoC grouped by theme */}
      <div className="inline-flex p-1 rounded-2xl bg-ground border border-line" role="radiogroup" aria-label="View">
        {[{ on: false, label: 'All organisations' }, { on: true, label: 'Find your theme' }].map((v) => (
          <button key={v.label} type="button" role="radio" aria-checked={themes === v.on} onClick={() => { if (themes !== v.on) showThemes(v.on); }}
            className={`px-4 py-2 rounded-xl text-sm font-[600] transition-colors cursor-pointer ${themes === v.on ? (v.on ? 'text-white bg-[linear-gradient(120deg,#e11d48,#7c3aed,#2563eb,#16a34a,#f59e0b)]' : 'bg-brand-500/15 text-brand-600') : 'text-ink-mid hover:text-ink'}`}>
            {v.label}
          </button>
        ))}
      </div>

      {/* Programme chips */}
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Programme">
        {[{ key: 'all' as const, label: 'All', hint: 'Every organisation' }, ...PROGRAM_FILTERS].map((f) => {
          const n = data.counts[f.key];
          const active = filters.program === f.key;
          // A programme with a handful of organisations is not worth a chip; its tag still shows on the cards.
          if ((n.orgs < MIN_CHIP_ORGS || !CHIP_PROGRAMS.has(f.key)) && !active) return null;
          return (
            <button key={f.key} type="button" role="radio" aria-checked={active} title={f.hint} onClick={() => update({ program: f.key, terms: [] })}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-[550] border transition-colors cursor-pointer ${active ? 'bg-brand-500/15 text-brand-600 border-brand-100' : 'bg-ground text-ink-mid border-line hover:text-ink hover:border-line-strong'}`}>
              {f.label}
              <span className={`text-[11px] tabular-nums px-1.5 py-0.5 rounded-md ${active ? 'bg-brand-500/15' : 'bg-panel-2'}`}>{n.orgs}</span>
            </button>
          );
        })}
      </div>

      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative isolate flex flex-1">
        <SearchEye />
        <input type="search" value={filters.search} onChange={(e) => update({ search: e.target.value })} placeholder="Search by name, technology or topic (e.g. rust, bioinformatics)"
          className="flex-1 bg-ground border border-line rounded-xl px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:outline-none focus:border-brand-100" />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-sm text-ink-mid">
            <span className="text-ink-soft">Sort</span>
            <select value={sort} onChange={(e) => update({ sort: e.target.value as SortKey })} className="bg-ground border border-line rounded-xl px-3 py-2 text-sm text-ink focus:outline-none focus:border-brand-100 cursor-pointer">
              {sortsFor(filters.program).filter((s) => s.key !== 'language' || ranked.length > 0).map((s) => <option key={s.key} value={s.key} title={s.hint}>{s.label}</option>)}
            </select>
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-ink-mid cursor-pointer select-none">
            <input type="checkbox" checked={filters.onlyOurs} onChange={(e) => update({ onlyOurs: e.target.checked })} className="accent-brand-500" />
            Only where NST contributes
          </label>
          {showFacets && (
            <button type="button" onClick={() => setDrawer(true)} className="lg:hidden inline-flex items-center gap-2 bg-ground border border-line rounded-xl px-3 py-2 text-sm text-ink-mid hover:text-ink cursor-pointer">
              Filters{facetCount > 0 && <span className="text-[11px] tabular-nums px-1.5 py-0.5 rounded-md bg-brand-500/15 text-brand-600">{facetCount}</span>}
            </button>
          )}
        </div>
      </div>

      {mine.signedIn && mine.orgs.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-ink font-[650]">My organisations</span>
          <span className="text-ink-faint tabular-nums text-xs">{mine.orgs.length} of {mine.max}</span>
          {mine.orgs.map((o) => (
            <span key={o.login} className="inline-flex items-center gap-1 rounded-full border border-brand-100 bg-brand-500/10 text-brand-600 text-xs font-[600] pl-2.5 pr-1 py-0.5">
              <button type="button" onClick={() => { if (!openByLogin(o.login)) setOpenLogin(null); }} title={`Open ${o.name}`} className="hover:underline underline-offset-2 cursor-pointer">{o.name}</button>
              <button type="button" onClick={() => mine.remove(o.login)} disabled={mine.busy === o.login} aria-label={`Remove ${o.name} from my organisations`} className="w-4 h-4 inline-flex items-center justify-center rounded-full hover:bg-brand-500/20 cursor-pointer disabled:opacity-50">×</button>
            </span>
          ))}
        </div>
      )}

      <p className="text-sm text-ink-soft">
        <span className="text-ink font-[650] tabular-nums">{shown.length}</span> {tally.subOrgs > 0 || tally.shared > 0 ? 'cards' : `organisation${shown.length === 1 ? '' : 's'}`}{current ? ` in ${current.label}` : ''}{filters.years.length ? ` ${[...filters.years].sort((a, b) => a - b).join(', ')}` : ''}
        {tally.gsocOrgs > 0 && <>{': '}<B n={tally.gsocOrgs} /> GSoC organisation{tally.gsocOrgs === 1 ? '' : 's'} with <B n={tally.gsocProjects} /> project{tally.gsocProjects === 1 ? '' : 's'}{tally.shared > 0 && ` (${tally.shared} share${tally.shared === 1 ? 's' : ''} a card with another)`}{tally.subOrgs > 0 && <>, plus <B n={tally.subOrgs} /> sub-organisation{tally.subOrgs === 1 ? '' : 's'} of umbrellas</>}</>}
        {tally.lfxOrgs > 0 && <>{tally.gsocOrgs > 0 ? '; ' : ': '}<B n={tally.lfxOrgs} /> with <B n={tally.lfxProjects} /> LFX slot{tally.lfxProjects === 1 ? '' : 's'}</>}
        {filters.program === 'sob' && tally.sobOrgs > 0 && <>{': '}<B n={tally.sobOrgs} /> with <B n={tally.sobProjects} /> funded project{tally.sobProjects === 1 ? '' : 's'}{sobOfficial && <> (Summer of Bitcoin reports <B n={sobOfficial.projects} /> projects for <B n={sobOfficial.orgs} /> organisations; the rest could not be tied to a GitHub organisation)</>}</>}
        {filters.program === 'sob' && tally.sobOrgs === 0 && sobOfficial && <>{': '}Summer of Bitcoin reports <B n={sobOfficial.projects} /> projects for <B n={sobOfficial.orgs} /> organisations, but has not published how many each took</>}
        {' · '}<span className="text-ink font-[650] tabular-nums">{withOurs}</span> with NST contributors
        {' · '}<span className="text-ink font-[650] tabular-nums">{totalContributors}</span> of us contributing
        {sort === 'language' && ranked.length > 0 && <span className="block md:inline md:ml-2 text-ink-faint">Sorted by how much of the code GitHub measures as {ranked.join(' and ')}, in the main repository of each organisation. Only the {measured} organisations with one clear main repository are listed; umbrellas and the rest have no single stack.</span>}
        {current?.hint && sort !== 'language' && <span className="block md:inline md:ml-2 text-ink-faint">{current.hint}</span>}
      </p>

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((ch) => (
            <button key={ch.label} type="button" onClick={ch.clear} className="inline-flex items-center gap-1 text-xs font-[600] px-2.5 py-1 rounded-full bg-brand-500 text-white hover:bg-brand-600 transition-colors cursor-pointer capitalize">
              {ch.label}<span aria-hidden="true">×</span>
            </button>
          ))}
          <button type="button" onClick={() => update(EMPTY_FACETS)} className="text-xs text-ink-soft hover:text-ink underline-offset-2 hover:underline ml-1 cursor-pointer">Clear all</button>
        </div>
      )}

      <div className={`grid gap-6 ${showFacets ? 'lg:grid-cols-[260px_minmax(0,1fr)]' : ''}`}>
        {showFacets && (
          <aside className="hidden lg:block">
            <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto overflow-x-hidden [scrollbar-width:thin] [scrollbar-gutter:stable] bg-ground border border-line rounded-2xl p-4 pr-2">
              <FacetPanel facets={facets} filters={filters} loading={loading} measured={measured} program={filters.program} onToggle={toggle} onClear={() => update(EMPTY_FACETS)} />
            </div>
          </aside>
        )}

        <div className="space-y-5 min-w-0">
          {themes ? (
            <ThemesView shown={shown} gsoc={gsoc} langs={langs} theme={theme} onTheme={(k) => showThemes(true, k)} renderCard={renderCard} />
          ) : (<>
          {visible.length === 0 ? (
            <div className="text-center py-16 bg-ground border border-line rounded-2xl text-ink-soft">
              <EmptyEye />
              <p className="text-sm font-[500]">Nothing matches.</p>
              <p className="text-xs text-ink-faint mt-1">{filters.onlyOurs ? 'Untick "only where NST contributes" to see every organisation.' : facetCount > 0 ? 'Clear a filter or two.' : 'Try another programme or search.'}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {visible.map((c) => (
                <div key={c.login} className="contents">{renderCard(c)}</div>
              ))}
            </div>
          )}
          {visible.length < shown.length && (
            <div className="flex justify-center">
              <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="bg-ground border border-line-strong hover:bg-panel text-ink font-[550] px-5 py-2.5 rounded-xl text-sm transition-colors cursor-pointer">
                Show {Math.min(PAGE, shown.length - visible.length)} more of {shown.length - visible.length}
              </button>
            </div>
          )}
          </>)}
        </div>
      </div>

      {open && (
        <OrgSheet card={open} meta={open.gsocSlug ? gsoc.get(open.gsocSlug) : undefined} years={yearsOf(open, gsoc, 'gsoc')} profile={langsOf(open, langs)}
          onMeasured={(login, profile) => setLangs((m) => ({ ...m, [login.toLowerCase()]: profile }))}
          onClose={() => setOpenLogin(null)} onPick={pickFromSheet} onOpen={openByLogin} mine={mine} />
      )}

      {drawer && showFacets && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <button type="button" aria-label="Close filters" onClick={() => setDrawer(false)} className="absolute inset-0 bg-ink/40 cursor-default" />
          <div className="absolute left-0 top-0 h-full w-[88%] max-w-sm bg-ground border-r border-line overflow-y-auto p-4">
            <FacetPanel facets={facets} filters={filters} loading={loading} measured={measured} program={filters.program} onToggle={toggle} onClear={() => update(EMPTY_FACETS)} />
            <button type="button" onClick={() => setDrawer(false)} className="mt-5 w-full bg-brand-500 text-white font-[600] rounded-xl py-2.5 text-sm cursor-pointer">Show {shown.length} organisation{shown.length === 1 ? '' : 's'}</button>
          </div>
        </div>
      )}
    </div>
  );
}

export type { OrgCard, ProgramKey };

function B({ n }: { n: number }) {
  return <span className="text-ink font-[650] tabular-nums">{n.toLocaleString('en-US')}</span>;
}

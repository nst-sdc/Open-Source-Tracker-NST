'use client';

import { useState } from 'react';
import type { ExplorerFilters, Facets } from '@/lib/org-explorer-filter';
import type { ProgramKey } from '@/lib/org-explorer-types';
import { LANGUAGE_QUICK_PICKS, languageColor } from '@/lib/org-languages-shared';

/** The filter column: one language picker, GSoC years, categories, frameworks
 *  and topics, each with how many organisations it keeps. */
const TERM_MONTHS: Record<number, string> = { 1: 'Mar–May', 2: 'Jun–Aug', 3: 'Sep–Nov' };

export function FacetPanel({ facets, filters, loading, measured, program, onToggle, onClear }: {
  facets: Facets;
  filters: ExplorerFilters;
  loading: boolean;
  /** Organisations with a GitHub language profile so far. */
  measured: number;
  program: ProgramKey | 'all';
  onToggle: (kind: 'years' | 'terms' | 'categories' | 'techs' | 'topics' | 'langs', value: string | number) => void;
  onClear: () => void;
}) {
  const active = filters.years.length + filters.categories.length + filters.techs.length + filters.topics.length + filters.langs.length;
  // Languages are picked above from what GitHub measures; the self-described list keeps only what that cannot answer (frameworks, tools).
  const measuredNames = new Set(facets.langs.map((l) => l.value.toLowerCase()));
  const tools = facets.techs.filter((t) => !measuredNames.has(t.value.toLowerCase()));
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-ink font-[650] text-sm">Filters</h2>
        {active > 0 && <button type="button" onClick={onClear} className="text-xs text-brand-600 hover:underline underline-offset-2 cursor-pointer">Clear {active}</button>}
      </div>

      <LanguagePicker langs={facets.langs} selected={filters.langs} measured={measured} onToggle={(v) => onToggle('langs', v)} />

      {(program === 'all' || program === 'gsoc' || program === 'lfx' || program === 'sob') && (
      <section>
        <h3 className="text-[11px] uppercase tracking-wider text-ink-soft font-[650] mb-2">{program === 'lfx' ? 'LFX year' : program === 'sob' ? 'Summer of Bitcoin year' : program === 'all' ? 'Year (GSoC or LFX)' : 'GSoC year'}</h3>
        <div className="grid grid-cols-4 gap-1.5">
          {facets.years.map((y) => {
            const on = filters.years.includes(y.value);
            return (
              <button key={y.value} type="button" onClick={() => onToggle('years', y.value)} aria-pressed={on} title={`${y.count} organisations in ${y.value}`}
                className={`text-xs font-[600] py-1.5 rounded-lg border tabular-nums transition-colors cursor-pointer ${on ? 'bg-brand-500 text-white border-brand-500' : 'bg-ground text-ink-mid border-line hover:border-line-strong hover:text-ink'}`}>
                {y.value}
              </button>
            );
          })}
        </div>
        {facets.years.length === 0 && <p className="text-xs text-ink-faint">No mentorship history in this selection.</p>}
      </section>
      )}

      {program === 'lfx' && facets.terms.length > 0 && (
      <section>
        <h3 className="text-[11px] uppercase tracking-wider text-ink-soft font-[650] mb-2">LFX term</h3>
        <div className="grid grid-cols-3 gap-1.5">
          {facets.terms.map((t) => {
            const on = filters.terms.includes(t.value);
            return (
              <button key={t.value} type="button" onClick={() => onToggle('terms', t.value)} aria-pressed={on} title={`${t.count} organisations have had a slot in Term ${t.value} (${TERM_MONTHS[t.value]}); combine with a year to see one term`}
                className={`py-1.5 rounded-lg border transition-colors cursor-pointer flex flex-col items-center leading-tight ${on ? 'bg-brand-500 text-white border-brand-500' : 'bg-ground text-ink-mid border-line hover:border-line-strong hover:text-ink'}`}>
                <span className="text-xs font-[650]">Term {t.value}</span>
                <span className={`text-[10px] ${on ? 'text-white/80' : 'text-ink-faint'}`}>{TERM_MONTHS[t.value]}</span>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-ink-faint mt-1.5">Organisations change from term to term; pick one to see who took mentees then.</p>
      </section>
      )}

      <CheckList title={program === 'lfx' ? 'Skills the LFX projects asked for' : 'Frameworks and tools'} items={tools} selected={filters.techs} onToggle={(v) => onToggle('techs', v)} initial={12} searchable loading={loading} />
    </div>
  );
}

/** The one language filter: the common languages as chips, any other through
 *  the search box. Counts are organisations GitHub measures the language in. */
function LanguagePicker({ langs, selected, measured, onToggle }: {
  langs: ReadonlyArray<{ value: string; count: number }>;
  selected: ReadonlyArray<string>;
  measured: number;
  onToggle: (v: string) => void;
}) {
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  const count = new Map(langs.map((t) => [t.value, t.count]));
  const quick: ReadonlyArray<string> = LANGUAGE_QUICK_PICKS;
  // Picked languages outside the common ones stay visible as chips; a search adds its matches.
  const extra = selected.filter((s) => !quick.includes(s));
  const found = query ? langs.filter((l) => l.value.toLowerCase().includes(query) && !quick.includes(l.value) && !extra.includes(l.value)).slice(0, 8).map((l) => l.value) : [];
  const chip = (t: string) => {
    const on = selected.includes(t);
    const n = count.get(t) ?? 0;
    return (
      <button key={t} type="button" onClick={() => { onToggle(t); setQ(''); }} aria-pressed={on} disabled={!on && n === 0 && measured > 0}
        className={`inline-flex items-center gap-1.5 text-[11.5px] font-[600] px-2.5 py-1 rounded-full border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-default ${on ? 'bg-brand-500 text-white border-brand-500' : 'bg-ground text-ink-mid border-line hover:border-line-strong hover:text-ink'}`}>
        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: languageColor(t) }} aria-hidden="true" />
        {t}{n > 0 && <span className={`tabular-nums ${on ? 'text-white/80' : 'text-ink-faint'}`}>{n}</span>}
      </button>
    );
  };
  return (
    <section>
      <h3 className="text-[11px] uppercase tracking-wider text-ink-soft font-[650] mb-1">Language</h3>
      <p className="text-[11px] text-ink-faint mb-2 leading-snug">What GitHub measures in an organisation&apos;s main repository. Organisations without one clear main repository are left out.</p>
      <div className="flex flex-wrap gap-1.5">{[...quick, ...extra].map(chip)}</div>
      {langs.length > quick.length && (
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Another language…" aria-label="Find another language" className="w-full mt-2 bg-ground border border-line rounded-lg px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-faint focus:outline-none focus:border-brand-100" />
      )}
      {query && (found.length > 0
        ? <div className="flex flex-wrap gap-1.5 mt-2">{found.map(chip)}</div>
        : <p className="text-[11px] text-ink-faint mt-2">No other language matches.</p>)}
      {measured === 0 && <p className="text-[11px] text-ink-faint mt-2">No organisation measured yet; the background refresh fills this in.</p>}
    </section>
  );
}

function CheckList({ title, items, selected, onToggle, initial, searchable, loading }: {
  title: string;
  items: ReadonlyArray<{ value: string; count: number }>;
  selected: ReadonlyArray<string>;
  onToggle: (v: string) => void;
  initial: number;
  searchable?: boolean;
  loading?: boolean;
}) {
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  // Selected values stay visible even when the counts no longer list them.
  const pool = query ? items.filter((i) => i.value.toLowerCase().includes(query)) : items;
  const shown = query ? pool : pool.slice(0, initial);
  const hidden = pool.length - shown.length;
  const missing = selected.filter((s) => !shown.some((i) => i.value === s)).map((value) => ({ value, count: 0 }));
  if (items.length === 0 && selected.length === 0) {
    return loading ? <section><h3 className="text-[11px] uppercase tracking-wider text-ink-soft font-[650] mb-2">{title}</h3><p className="text-xs text-ink-faint">Loading…</p></section> : null;
  }
  return (
    <section>
      <h3 className="text-[11px] uppercase tracking-wider text-ink-soft font-[650] mb-2">{title}</h3>
      {searchable && items.length > initial && (
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Find a ${title.toLowerCase()}`} className="w-full mb-2 bg-ground border border-line rounded-lg px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-faint focus:outline-none focus:border-brand-100" />
      )}
      <ul className="space-y-0.5">
        {[...missing, ...shown].map((i) => {
          const on = selected.includes(i.value);
          return (
            <li key={i.value}>
              <label className={`flex items-center gap-2 text-xs rounded-lg px-1.5 py-1 cursor-pointer select-none hover:bg-panel ${on ? 'text-ink font-[600]' : 'text-ink-mid'}`}>
                <input type="checkbox" checked={on} onChange={() => onToggle(i.value)} className="accent-brand-500" />
                <span className="flex-1 truncate capitalize">{i.value}</span>
                <span className="text-ink-faint tabular-nums">{i.count}</span>
              </label>
            </li>
          );
        })}
      </ul>
      {hidden > 0 && !query && searchable && (
        <p className="text-[11px] text-ink-faint mt-1 px-1.5">The {initial} most common. Type above to find any other.</p>
      )}
    </section>
  );
}

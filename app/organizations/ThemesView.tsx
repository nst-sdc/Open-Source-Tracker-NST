'use client';

import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { ORG_THEMES, themesOf, type OrgTheme, type ThemeKey } from '@/lib/org-themes';
import type { OrgCard } from '@/lib/org-explorer-types';
import { langsOf, metaOf, type GsocMap, type LangMap } from '@/lib/org-explorer-filter';

/** Line drawings, one per theme, drawn in currentColor on a 120×90 box. */
const ART: Record<ThemeKey, ReactNode> = {
  arts: <><path d="M60 12c-26 0-44 16-44 34 0 14 12 22 24 22 7 0 8-6 6-10-2-5 1-9 7-9h10c15 0 25-8 25-18C88 19 76 12 60 12z" /><circle cx="40" cy="36" r="5" fill="currentColor" /><circle cx="56" cy="26" r="5" fill="currentColor" /><circle cx="73" cy="30" r="5" fill="currentColor" /><path d="M84 78l22-38" strokeWidth="5" /></>,
  edit: <><rect x="10" y="14" width="100" height="62" rx="6" /><rect x="18" y="24" width="34" height="12" rx="3" fill="currentColor" /><rect x="56" y="24" width="46" height="12" rx="3" /><rect x="18" y="42" width="52" height="12" rx="3" /><rect x="74" y="42" width="28" height="12" rx="3" fill="currentColor" opacity=".6" /><path d="M62 8v74" /><path d="M56 8h12l-6 7z" fill="currentColor" /></>,
  music: <>{[10, 26, 40, 22, 34, 14, 28].map((h, i) => <path key={i} d={`M${12 + i * 10} ${50 - h / 2}v${h}`} strokeWidth="5" />)}<path d="M92 66V20l20-6v44" /><circle cx="86" cy="66" r="7" fill="currentColor" /><circle cx="106" cy="58" r="7" fill="currentColor" /></>,
  games: <><path d="M30 30h60c12 0 20 10 20 24s-8 20-16 20c-6 0-10-6-14-10H40c-4 4-8 10-14 10-8 0-16-6-16-20s8-24 20-24z" /><path d="M34 46v14M27 53h14" /><circle cx="80" cy="48" r="4" fill="currentColor" /><circle cx="90" cy="58" r="4" fill="currentColor" /></>,
  robot: <><path d="M60 8v10" /><circle cx="60" cy="7" r="4" fill="currentColor" /><rect x="32" y="18" width="56" height="40" rx="10" /><circle cx="48" cy="36" r="6" fill="currentColor" /><circle cx="72" cy="36" r="6" fill="currentColor" /><path d="M48 49h24M32 38H22M88 38h10M22 30v16M98 30v16" /><rect x="42" y="62" width="36" height="20" rx="5" /></>,
  hardware: <><rect x="34" y="20" width="52" height="50" rx="6" /><rect x="46" y="32" width="28" height="26" rx="3" fill="currentColor" />{[30, 42, 54, 66].map((y) => <path key={y} d={`M22 ${y - 4}h12M86 ${y - 4}h12`} />)}{[44, 56, 68, 80].map((x) => <path key={x} d={`M${x - 4} 8v12M${x - 4} 70v12`} />)}</>,
  space: <><circle cx="56" cy="48" r="20" fill="currentColor" opacity=".9" /><ellipse cx="56" cy="48" rx="40" ry="11" transform="rotate(-18 56 48)" /><path d="M98 12l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5zM18 14l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z" fill="currentColor" /><circle cx="104" cy="70" r="2.5" fill="currentColor" /><circle cx="16" cy="74" r="2" fill="currentColor" /></>,
  health: <><path d="M60 80S16 54 16 30c0-12 9-20 20-20 10 0 18 6 24 14 6-8 14-14 24-14 11 0 20 8 20 20 0 24-44 50-44 50z" /><path d="M24 44h20l6-12 10 24 8-16 5 4h23" strokeWidth="3.5" /></>,
  math: <><path d="M14 14h34L30 45l18 31H14" /><path d="M62 24h44M74 24v44M94 24c0 14 0 30 8 44" /><path d="M62 76h44" opacity=".5" /><circle cx="70" cy="50" r="3" fill="currentColor" /></>,
  learn: <><path d="M14 16h40l4 4h8v14H14z" fill="currentColor" /><path d="M26 38h44l4 4h8v14H26z" /><path d="M26 60h30l4 4h8v14H26z" fill="currentColor" opacity=".5" /><path d="M92 30l-10 12 10 12M104 30l10 12-10 12" /></>,
  lang: <><path d="M38 14c-12 0-12 8-12 16s-2 14-10 15c8 1 10 7 10 15s0 16 12 16M82 14c12 0 12 8 12 16s2 14 10 15c-8 1-10 7-10 15s0 16-12 16" /><path d="M50 58l20-26" /><circle cx="50" cy="36" r="4" fill="currentColor" /><circle cx="70" cy="56" r="4" fill="currentColor" /></>,
  cloud: <><path d="M34 62h54c11 0 18-8 18-17s-7-16-17-16c-2-11-12-19-24-19-11 0-20 7-23 17-10 0-18 8-18 18s4 17 10 17z" /><path d="M40 76h40M60 62v14" /><rect x="34" y="72" width="12" height="10" rx="2" fill="currentColor" /><rect x="74" y="72" width="12" height="10" rx="2" fill="currentColor" /></>,
  ai: <><circle cx="60" cy="45" r="10" fill="currentColor" />{[[22, 18], [98, 18], [22, 72], [98, 72], [14, 45], [106, 45]].map(([x, y], i) => <g key={i}><path d={`M60 45L${x} ${y}`} /><circle cx={x} cy={y} r="5" fill="currentColor" /></g>)}</>,
  security: <><path d="M60 8l38 14v22c0 22-16 36-38 42-22-6-38-20-38-42V22z" /><rect x="46" y="42" width="28" height="22" rx="4" fill="currentColor" /><path d="M51 42v-7a9 9 0 0118 0v7" /></>,
  science: <><path d="M48 10h24M52 10v26L28 76c-2 4 1 8 5 8h54c4 0 7-4 5-8L68 36V10" /><path d="M38 60h44" /><circle cx="54" cy="70" r="4" fill="currentColor" /><circle cx="68" cy="66" r="3" fill="currentColor" /></>,
  data: <><ellipse cx="60" cy="18" rx="34" ry="10" /><path d="M26 18v54c0 6 15 10 34 10s34-4 34-10V18M26 36c0 6 15 10 34 10s34-4 34-10M26 54c0 6 15 10 34 10s34-4 34-10" /></>,
  web: <><rect x="10" y="12" width="100" height="66" rx="8" /><path d="M10 28h100" /><circle cx="20" cy="20" r="2.5" fill="currentColor" /><circle cx="29" cy="20" r="2.5" fill="currentColor" /><circle cx="38" cy="20" r="2.5" fill="currentColor" /><rect x="20" y="38" width="36" height="30" rx="3" fill="currentColor" opacity=".7" /><path d="M66 42h32M66 52h32M66 62h20" /></>,
  os: <><rect x="10" y="12" width="100" height="66" rx="8" /><path d="M24 34l14 11-14 11M46 58h26" strokeWidth="4" /></>,
  devtools: <><path d="M78 14a18 18 0 00-22 24L18 76l10 10 38-38a18 18 0 0024-22l-12 12-10-2-2-10z" /></>,
  maps: <><path d="M10 22l30-10 40 12 30-10v56l-30 10-40-12-30 10z" /><path d="M40 12v56M80 24v56" opacity=".5" /><path d="M60 26c-9 0-15 7-15 15 0 11 15 25 15 25s15-14 15-25c0-8-6-15-15-15z" fill="currentColor" /></>,
  social: <><path d="M14 16h56a8 8 0 018 8v26a8 8 0 01-8 8H38l-14 12V58h-10a8 8 0 01-8-8V24a8 8 0 018-8z" /><path d="M86 34h20a8 8 0 018 8v22a8 8 0 01-8 8h-4v10L90 72H70a8 8 0 01-8-8v-2" /></>,
  chain: <><circle cx="44" cy="45" r="26" /><path d="M38 33h12a7 7 0 010 14H38zM38 47h14a7 7 0 010 14H38zM38 29v36M46 29v4M46 61v4" /><rect x="78" y="22" width="30" height="20" rx="4" /><rect x="78" y="50" width="30" height="20" rx="4" fill="currentColor" /></>,
  other: <>{[[30, 30], [60, 30], [90, 30], [30, 60], [60, 60], [90, 60]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="9" fill={i % 2 ? 'currentColor' : 'none'} />)}</>,
};

function ThemeArt({ k, className = '' }: { k: ThemeKey; className?: string }) {
  return (
    <svg viewBox="0 0 120 90" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
      {ART[k]}
    </svg>
  );
}

/** The theme's drawing tiled faintly across a band, tilted: the theme as a texture. */
function Pattern({ k, size = 56, opacity = 0.14 }: { k: ThemeKey; size?: number; opacity?: number }) {
  const id = `pat-${k}-${size}`;
  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true" style={{ opacity }}>
      <defs>
        <pattern id={id} width={size * 1.6} height={size * 1.25} patternUnits="userSpaceOnUse" patternTransform="rotate(-14)">
          <svg viewBox="0 0 120 90" width={size} height={size * 0.75} fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" style={{ color: '#fff' }}>{ART[k]}</svg>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

const grad = (t: OrgTheme): CSSProperties => ({ backgroundImage: `linear-gradient(135deg, ${t.from}, ${t.to})` });
/** Cards per section before "Show more", with every theme shown, and with one picked. */
const PEEK = 6;
const STEP = 48;

interface Props {
  /** The cards after every filter, search and sort of the page, in its order. */
  shown: OrgCard[];
  gsoc: GsocMap;
  langs: LangMap;
  theme: ThemeKey | null;
  onTheme: (k: ThemeKey | null) => void;
  /** The page's own card, so a themed card is the same card. */
  renderCard: (c: OrgCard) => ReactNode;
}

export function ThemesView({ shown, gsoc, langs, theme, onTheme, renderCard }: Props) {
  // Each theme's cards, in the page's sort order.
  const byTheme = useMemo(() => {
    const m = new Map<ThemeKey, OrgCard[]>(ORG_THEMES.map((t) => [t.key, []]));
    for (const c of shown) for (const k of themesOf(c, metaOf(c, gsoc), (slug) => gsoc.get(slug), langsOf(c, langs)?.languages[0]?.[0])) m.get(k)!.push(c);
    return m;
  }, [shown, gsoc, langs]);
  const [more, setMore] = useState<Partial<Record<ThemeKey, number>>>({});
  const sections = ORG_THEMES.filter((t) => (theme ? t.key === theme : true) && byTheme.get(t.key)!.length > 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl md:text-3xl font-[750] text-ink tracking-tight">Wanna do GSoC for fun? Find your theme.</h2>
        <p className="text-ink-soft mt-1.5 text-[15px] max-w-2xl">The same organisations, filters and numbers as the full list, grouped by what you would build there. One organisation can sit in several themes. Pick one that matches what you already love doing.</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2.5" role="radiogroup" aria-label="Theme">
        {ORG_THEMES.map((t) => {
          const n = byTheme.get(t.key)!.length;
          const active = theme === t.key;
          const dim = (theme !== null && !active) || n === 0;
          return (
            <button key={t.key} type="button" role="radio" aria-checked={active} onClick={() => onTheme(active ? null : t.key)} style={grad(t)}
              className={`group relative overflow-hidden rounded-2xl text-left text-white p-3 pt-[58px] min-h-[124px] flex flex-col justify-end cursor-pointer transition-all focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink ${active ? 'ring-4 ring-ink/80 scale-[1.02]' : ''} ${dim ? 'opacity-45 hover:opacity-80' : 'hover:-translate-y-0.5 hover:shadow-lg'}`}>
              <Pattern k={t.key} size={30} opacity={0.12} />
              <ThemeArt k={t.key} className="absolute right-2.5 top-2.5 w-[64px] h-[48px] text-white/90 transition-transform group-hover:rotate-[-4deg] motion-reduce:transition-none" />
              <span className="relative text-[15px] font-[750] leading-tight">{t.title}</span>
              <span className="relative mt-1.5 text-[11px] font-[700] bg-white/20 rounded-md px-1.5 py-0.5 self-start tabular-nums">{n.toLocaleString('en-US')} {n === 1 ? 'organisation' : 'organisations'}</span>
            </button>
          );
        })}
      </div>

      {sections.length === 0 && (
        <div className="text-center py-16 bg-ground border border-line rounded-2xl text-ink-soft text-sm">Nothing matches. Clear a filter or pick another theme.</div>
      )}

      {sections.map((t) => {
        const list = byTheme.get(t.key)!;
        const limit = more[t.key] ?? (theme ? STEP : PEEK);
        const visible = list.slice(0, limit);
        return (
          <section key={t.key} aria-labelledby={`theme-${t.key}`} className="rounded-3xl overflow-hidden border border-line" style={{ background: `linear-gradient(180deg, ${t.from}14, transparent 320px)` }}>
            <div style={grad(t)} className="relative text-white px-5 md:px-8 py-6 md:py-8 overflow-hidden">
              <Pattern k={t.key} />
              <div aria-hidden="true" className="absolute -right-16 -bottom-24 w-80 h-80 rounded-full bg-white/10" />
              <ThemeArt k={t.key} className="absolute right-4 md:right-10 top-1/2 -translate-y-1/2 w-36 md:w-56 h-28 md:h-44 text-white/85 drop-shadow-[0_6px_18px_rgba(0,0,0,.25)]" />
              <div className="relative max-w-[calc(100%-9rem)] md:max-w-[calc(100%-16rem)]">
                <h3 id={`theme-${t.key}`} className="text-3xl md:text-4xl font-[800] tracking-tight leading-tight">{t.title}</h3>
                <p className="text-white/90 mt-1.5 max-w-xl text-[15px]">{t.hook}</p>
                <dl className="mt-4 flex flex-wrap gap-2.5">
                  {stats(list).map(([label, value]) => (
                    <div key={label} className="rounded-xl bg-white/15 backdrop-blur-sm ring-1 ring-white/25 px-3 py-1.5">
                      <dt className="text-[11px] text-white/80 font-[600]">{label}</dt>
                      <dd className="text-xl font-[800] tabular-nums leading-tight">{value}</dd>
                    </div>
                  ))}
                </dl>
                {topTech(list, gsoc).length > 0 && (
                  <p className="mt-3 flex flex-wrap gap-1.5">
                    {topTech(list, gsoc).map((x) => <span key={x} className="text-[11.5px] font-[650] rounded-full bg-black/20 px-2.5 py-0.5">{x}</span>)}
                  </p>
                )}
              </div>
            </div>
            <div className="p-4 md:p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">{visible.map((c) => (
                <div key={c.login} className="relative rounded-2xl p-[3px] transition-shadow hover:shadow-[0_8px_28px_-8px_var(--g)]" style={{ ...grad(t), '--g': t.from } as CSSProperties}>
                  <div className="h-full rounded-[14px] overflow-hidden [&>*]:h-full [&>*]:rounded-[14px] [&>*]:border-0">{renderCard(c)}</div>
                </div>
              ))}</div>
              {visible.length < list.length && (
                <div className="flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={() => setMore((m) => ({ ...m, [t.key]: limit + STEP }))} style={{ color: t.ink, borderColor: t.from }}
                    className="bg-ground border-2 font-[650] px-5 py-2.5 rounded-xl text-sm cursor-pointer hover:bg-panel transition-colors">
                    Show {Math.min(STEP, list.length - visible.length)} more of {list.length - visible.length}
                  </button>
                  {!theme && (
                    <button type="button" onClick={() => onTheme(t.key)} className="text-sm font-[600] text-ink-soft hover:text-ink px-3 py-2.5 cursor-pointer underline-offset-2 hover:underline">
                      Only {t.title}
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** Headline numbers for a theme's banner. */
function stats(list: OrgCard[]): Array<[string, string]> {
  const people = new Set(list.flatMap((c) => c.people)).size;
  const in2026 = list.filter((c) => c.years?.includes(2026)).length;
  const slots = list.reduce((n, c) => n + (c.gsocSlots?.['2026'] ?? 0), 0);
  const out: Array<[string, string]> = [['Organisations', list.length.toLocaleString('en-US')]];
  if (in2026) out.push(['In GSoC 2026', in2026.toLocaleString('en-US')]);
  if (slots) out.push(['GSoC 2026 projects', slots.toLocaleString('en-US')]);
  out.push(['NST students here', people.toLocaleString('en-US')]);
  return out;
}

/** The technologies most of a theme's organisations use, for the banner. */
function topTech(list: OrgCard[], gsoc: GsocMap): string[] {
  const n = new Map<string, number>();
  for (const c of list) for (const t of (metaOf(c, gsoc)?.technologies ?? []).slice(0, 6)) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t]) => t);
}

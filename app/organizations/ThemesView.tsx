'use client';

import type { CSSProperties } from 'react';
import { ORG_THEMES, type OrgTheme, type ThemeKey } from '@/lib/org-themes';
import type { GsocOrg, OrgCard } from '@/lib/org-explorer-types';
import type { GsocMap } from '@/lib/org-explorer-filter';

const LAST = 2026;

/** A drawing for each theme, white line art on the theme's gradient. */
function ThemeArt({ k, className = '' }: { k: ThemeKey; className?: string }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 3, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 120 90" className={className} aria-hidden="true">
      {k === 'arts' && (
        <g {...p}>
          <path d="M60 12c-26 0-44 16-44 34 0 14 12 22 24 22 7 0 8-6 6-10-2-5 1-9 7-9h10c15 0 25-8 25-18C88 19 76 12 60 12z" />
          <circle cx="40" cy="36" r="5" fill="currentColor" /><circle cx="56" cy="26" r="5" fill="currentColor" opacity=".8" />
          <circle cx="73" cy="30" r="5" fill="currentColor" opacity=".6" />
          <path d="M84 78l22-38" strokeWidth="5" /><path d="M106 40l4-8" strokeWidth="7" />
        </g>
      )}
      {k === 'edit' && (
        <g {...p}>
          <rect x="10" y="14" width="100" height="62" rx="6" />
          <rect x="18" y="24" width="34" height="12" rx="3" fill="currentColor" opacity=".9" />
          <rect x="56" y="24" width="46" height="12" rx="3" />
          <rect x="18" y="42" width="52" height="12" rx="3" />
          <rect x="74" y="42" width="28" height="12" rx="3" fill="currentColor" opacity=".6" />
          <rect x="18" y="60" width="22" height="8" rx="3" fill="currentColor" opacity=".4" />
          <path d="M62 8v74" strokeWidth="2.5" /><path d="M56 8h12l-6 7z" fill="currentColor" />
        </g>
      )}
      {k === 'music' && (
        <g {...p}>
          {[8, 18, 28, 38, 48, 58, 68].map((x, i) => {
            const h = [10, 26, 40, 22, 34, 14, 28][i];
            return <path key={x} d={`M${x + 4} ${50 - h / 2}v${h}`} strokeWidth="5" />;
          })}
          <path d="M92 66V20l20-6v44" /><circle cx="86" cy="66" r="7" fill="currentColor" /><circle cx="106" cy="58" r="7" fill="currentColor" />
        </g>
      )}
      {k === 'robot' && (
        <g {...p}>
          <path d="M60 8v10" /><circle cx="60" cy="7" r="4" fill="currentColor" />
          <rect x="32" y="18" width="56" height="40" rx="10" />
          <circle cx="48" cy="36" r="6" fill="currentColor" /><circle cx="72" cy="36" r="6" fill="currentColor" />
          <path d="M48 49h24" />
          <path d="M32 38h-10M88 38h10" /><path d="M22 30v16M98 30v16" />
          <rect x="42" y="62" width="36" height="20" rx="5" />
          <path d="M52 72h16" />
        </g>
      )}
      {k === 'learn' && (
        <g {...p}>
          <path d="M14 16h40l4 4h8v14H14z" fill="currentColor" opacity=".9" />
          <path d="M26 38h44l4 4h8v14H26z" />
          <path d="M26 60h30l4 4h8v14H26z" fill="currentColor" opacity=".5" />
          <path d="M92 30l-10 12 10 12M104 30l10 12-10 12" />
        </g>
      )}
    </svg>
  );
}

function grad(t: OrgTheme): CSSProperties {
  return { backgroundImage: `linear-gradient(135deg, ${t.from}, ${t.to})` };
}

interface Props {
  cards: OrgCard[];
  gsoc: GsocMap;
  /** The theme shown, or null for all of them. */
  theme: ThemeKey | null;
  onTheme: (k: ThemeKey | null) => void;
  /** Open a card's sheet; false when the organisation has no card. */
  onOpen: (login: string) => boolean;
}

export function ThemesView({ cards, gsoc, theme, onTheme, onOpen }: Props) {
  const cardOf = (slug: string) =>
    cards.find((c) => c.gsocSlug === slug || Object.values(c.gsocSlugByYear ?? {}).includes(slug));
  const shown = theme ? ORG_THEMES.filter((t) => t.key === theme) : ORG_THEMES;

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl md:text-3xl font-[750] text-ink tracking-tight">Wanna do GSoC for fun? Find your theme.</h2>
        <p className="text-ink-soft mt-1.5 text-[15px] max-w-2xl">Organisations from GSoC 2025 and 2026, grouped by what you would enjoy building. Pick one that matches what you already love doing.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3" role="radiogroup" aria-label="Theme">
        {ORG_THEMES.map((t) => {
          const active = theme === t.key;
          const dim = theme !== null && !active;
          return (
            <button key={t.key} type="button" role="radio" aria-checked={active} onClick={() => onTheme(active ? null : t.key)}
              style={grad(t)}
              className={`group relative overflow-hidden rounded-2xl text-left text-white p-4 pt-[76px] min-h-[180px] flex flex-col justify-end cursor-pointer transition-all focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink ${active ? 'ring-4 ring-ink/80 scale-[1.02]' : ''} ${dim ? 'opacity-45 hover:opacity-80' : 'hover:-translate-y-0.5 hover:shadow-lg'}`}>
              <ThemeArt k={t.key} className="absolute right-3 top-3 w-[84px] h-[62px] text-white/90 transition-transform group-hover:rotate-[-4deg] motion-reduce:transition-none" />
              <span className="relative text-[17px] font-[750] leading-tight">{t.title}</span>
              <span className="relative text-[12.5px] text-white/90 leading-snug mt-1">{t.hook}</span>
              <span className="relative mt-2 text-[11px] font-[700] bg-white/20 rounded-md px-1.5 py-0.5 self-start tabular-nums">{t.orgs.length} organisations</span>
            </button>
          );
        })}
      </div>

      {shown.map((t) => (
        <section key={t.key} aria-labelledby={`theme-${t.key}`} className="rounded-3xl overflow-hidden border border-line bg-ground">
          <div style={grad(t)} className="relative text-white px-5 md:px-7 py-6 overflow-hidden">
            <ThemeArt k={t.key} className="absolute right-3 md:right-8 top-1/2 -translate-y-1/2 w-36 md:w-48 h-28 md:h-36 text-white/30" />
            <h3 id={`theme-${t.key}`} className="relative text-2xl md:text-3xl font-[800] tracking-tight">{t.title}</h3>
            <p className="relative text-white/90 mt-1 max-w-xl text-[15px]">{t.hook}</p>
          </div>
          <div className="p-4 md:p-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {t.orgs.map((o) => {
              const meta: GsocOrg | undefined = gsoc.get(o.slug);
              const card = cardOf(o.slug);
              const years = (card?.years ?? meta?.years ?? []).filter((y) => y >= 2025);
              const name = meta?.name ?? card?.name ?? o.slug;
              const logo = meta?.image ?? card?.avatarUrl ?? '';
              const inLast = years.includes(LAST);
              const open = () => { if (!card || !onOpen(card.login)) window.open(`https://summerofcode.withgoogle.com/programs/${inLast ? LAST : 2025}/organizations/${o.slug}`, '_blank', 'noopener'); };
              return (
                <button key={o.slug} type="button" onClick={open}
                  style={{ '--t': t.ink, '--f': t.from } as CSSProperties}
                  className="group text-left flex gap-3 items-start rounded-2xl border border-line bg-ground p-3.5 hover:border-[var(--f)] hover:shadow-md transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--f)]">
                  {logo
                    // eslint-disable-next-line @next/next/no-img-element -- remote logos by URL, no loader
                    ? <img src={logo} alt="" className="w-12 h-12 rounded-xl ring-1 ring-line object-contain bg-white shrink-0" loading="lazy" />
                    : <span style={grad(t)} className="w-12 h-12 rounded-xl shrink-0 grid place-items-center text-white font-[800]">{name.slice(0, 1)}</span>}
                  <span className="min-w-0 flex-1">
                    <span className="block font-[650] text-ink leading-snug group-hover:text-[var(--t)]">{name}</span>
                    <span className="block text-[13px] text-ink-mid mt-0.5 leading-snug">{o.note}</span>
                    <span className="flex flex-wrap items-center gap-1.5 mt-2">
                      {[2025, 2026].map((y) => (
                        <span key={y} className={`text-[11px] font-[650] px-1.5 py-0.5 rounded-md tabular-nums ${years.includes(y) ? 'text-white' : 'text-ink-faint bg-panel-2 line-through'}`}
                          style={years.includes(y) ? grad(t) : undefined}>{y}</span>
                      ))}
                      {card && card.contributors > 0 && (
                        <span className="text-[11px] font-[600] text-ink-soft">{card.contributors} from NST</span>
                      )}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}

      <p className="text-xs text-ink-faint">Grouped by hand from Google&apos;s official GSoC 2025 and 2026 organisation lists. A crossed-out year means the organisation was not in GSoC that year. The 2027 list comes out on 18 February 2027.</p>
    </div>
  );
}

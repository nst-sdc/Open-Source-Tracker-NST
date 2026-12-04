'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { KIND_LABEL, type Recognition, type RecognitionMap } from '@/lib/recognition-types';
import Image from 'next/image';
import type { LeaderboardRow, LeaderboardQuery, RankMovement } from '@/lib/leaderboard';

// avgScore is a repo multiplier average in [0.15, 3.0]; shown out of 10
// like every other impact number (lib/display-scale). Display only.
import { impactOutOf10, outOf10 } from '@/lib/display-scale';

interface GridProps {
  /** First page of ranked contributors; each row already carries its
   *  position on the full leaderboard, so filtering never renumbers anyone. */
  active: LeaderboardRow[];
  activeTotal: number;
  /** First page of registered-but-inactive students (empty in org mode). */
  other: LeaderboardRow[];
  otherTotal: number;
  /** The filters the page was rendered with, re-sent for further pages. */
  query: LeaderboardQuery;
  period: string;
  /** Human-readable form of the selected period, e.g. "last 24 hours". */
  periodLabel: string;
  from?: string;
  to?: string;
  /** Organisation currently filtered on, carried into profile links so the
   *  context survives the click. */
  orgContext?: {
    name: string;
    login: string;
  };
  recognitions?: RecognitionMap;
}

/**
 * Pulls further pages from /api/leaderboard as the reader scrolls. The
 * sentinel element sits under the list; when it comes into view the next 50
 * rows are fetched. A button does the same for keyboards and for browsers
 * without IntersectionObserver.
 */
/** The contributors URL for the same filters with a different order. */
function hrefWithSort(query: LeaderboardQuery, sort: 'rating' | 'impact'): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v && k !== 'sort') params.set(k, String(v));
  if (sort === 'impact') params.set('sort', 'impact');
  const qs = params.toString();
  return `/contributors${qs ? `?${qs}` : ''}`;
}

function usePagedRows(section: 'active' | 'other', initial: LeaderboardRow[], total: number, query: LeaderboardQuery) {
  const [rows, setRows] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const hasMore = rows.length < total;

  const loadMore = useCallback(async () => {
    if (loading || !hasMore) return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(query)) if (v) params.set(k, String(v));
      params.set('section', section);
      params.set('offset', String(rows.length));
      const res = await fetch(`/api/leaderboard?${params}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { rows: LeaderboardRow[] };
      setRows((r) => {
        const seen = new Set(r.map((x) => x.login.toLowerCase()));
        return [...r, ...data.rows.filter((x) => !seen.has(x.login.toLowerCase()))];
      });
    } catch {
      setError('Could not load more right now.');
    } finally {
      setLoading(false);
    }
  }, [loading, hasMore, query, section, rows.length]);

  // The sentinel is attached through a state-backed callback ref, so the
  // observer is (re)created when the element mounts, not read during render.
  const [sentinelEl, setSentinelEl] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!sentinelEl || !hasMore || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) void loadMore();
    }, { rootMargin: '600px 0px' });
    io.observe(sentinelEl);
    return () => io.disconnect();
  }, [sentinelEl, hasMore, loadMore]);

  return { rows, hasMore, loading, error, loadMore, sentinel: setSentinelEl };
}

function CrownIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M2.5 7.5 6 10.5 12 4l6 6.5 3.5-3v9a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-9Z" />
    </svg>
  );
}

function MergeIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="18" cy="18" r="3" />
      <circle cx="6" cy="6" r="3" />
      <path d="M6 21V9a9 9 0 0 0 9 9" />
    </svg>
  );
}

function StarIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="m12 2.6 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3-5.8 3 1.1-6.5L2.6 9.4l6.5-.9L12 2.6Z" />
    </svg>
  );
}

function RecognitionStar({ recognition }: { recognition?: Recognition }) {
  if (!recognition || recognition.kinds.length === 0) {
    return <span className="w-3.5 shrink-0" aria-hidden="true" />;
  }

  const kinds = recognition.kinds.map((k) => KIND_LABEL[k]).join(' · ');

  return (
    <span className="relative group/star shrink-0 inline-flex" tabIndex={0}>
      <StarIcon className="w-3.5 h-3.5 text-brand-600" />
      <span className="sr-only">{kinds}: {recognition.items.map((i) => i.label).join(', ')}</span>

      <span
        role="tooltip"
        /* left-0, not centred: the list clips overflow and cut a centred card in half. */
        className="pointer-events-none absolute left-0 top-full z-50 mt-2 w-max max-w-[260px]
                   origin-top-left scale-95 opacity-0 transition-[opacity,scale] duration-150
                   group-hover/star:opacity-100 group-hover/star:scale-100
                   group-focus-within/star:opacity-100 group-focus-within/star:scale-100
                   rounded-xl border border-line bg-ground shadow-card-hover px-3 py-2.5 text-left"
      >
        <span className="flex items-center gap-1.5 text-[11px] font-[650] uppercase tracking-[0.06em] text-brand-600">
          <StarIcon className="w-3 h-3" />
          {kinds}
        </span>
        <span className="mt-1.5 block space-y-1">
          {/* Text, not links: the whole row is a <Link>, and nesting an <a>
              inside it is invalid HTML and would swallow the row click. The
              profile page links them instead. */}
          {recognition.items.slice(0, 5).map((i) => (
            <span key={i.label} className="block text-[12.5px] leading-snug text-ink">{i.label}</span>
          ))}
          {recognition.items.length > 5 && (
            <span className="block text-[11.5px] text-ink-soft">
              +{recognition.items.length - 5} more
            </span>
          )}
        </span>
      </span>
    </span>
  );
}

/**
 * Cricbuzz-style movement marker next to a rank: ▲3 climbed three places,
 * ▼1 dropped one, NEW first ranked since yesterday's snapshot. Unchanged
 * rows show nothing so the column stays quiet.
 */
export function MoveBadge({ move, className = '' }: { move?: RankMovement; className?: string }) {
  if (!move) return null;
  if (move.isNew) {
    return (
      <span title="Ranked for the first time since yesterday" className={`inline-flex items-center text-[9.5px] font-[700] tracking-wide text-brand-600 ${className}`}>
        NEW
      </span>
    );
  }
  if (move.delta === 0) return null;
  const up = move.delta > 0;
  const places = Math.abs(move.delta);
  return (
    <span
      title={`${up ? 'Up' : 'Down'} ${places} place${places === 1 ? '' : 's'} since yesterday`}
      className={`inline-flex items-center gap-px text-[11px] font-[650] tabular-nums ${up ? 'text-success-600' : 'text-error-600'} ${className}`}
    >
      <svg className="w-2.5 h-2.5" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
        {up ? <path d="M5 1.5 9 7.5H1z" /> : <path d="M5 8.5 1 2.5h8z" />}
      </svg>
      {places}
      <span className="sr-only">{up ? ' up' : ' down'}</span>
    </span>
  );
}

function RankCell({ rank, recognition, move }: { rank: number; recognition?: Recognition; move?: RankMovement }) {
  const medal =
    rank === 1 ? 'bg-gold-400 text-ink-on-accent' : rank === 2 ? 'bg-panel-2 text-ink-mid' : rank === 3 ? 'bg-warning-200 text-warning-800' : null;
  // Wraps so the badge drops under the number in the 48px phone column
  // instead of running into the avatar.
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1 gap-y-0.5">
      <RecognitionStar recognition={recognition} />
      {medal ? (
        <span className={`inline-flex items-center gap-1 ${medal} rounded-full px-2.5 py-1 text-[12px] font-[650] tabular-nums`}>
          <CrownIcon className="w-3 h-3" />{rank}
        </span>
      ) : (
        <span className="text-[14px] font-[650] text-ink-soft tabular-nums">{rank}</span>
      )}
      <MoveBadge move={move} />
    </span>
  );
}

const ROW_GRID =
  'grid grid-cols-[48px_minmax(0,1fr)_76px] md:grid-cols-[64px_minmax(0,1fr)_84px_72px_56px_56px_28px] lg:grid-cols-[76px_minmax(0,280px)_1fr_1fr_1fr_1fr_1fr_1fr_36px] gap-3 items-center';

function ContributorRow({
  summary,
  rank,
  period,
  from,
  to,
  org,
  recognition,
}: {
  summary: LeaderboardRow;
  rank: number;
  period: string;
  from?: string;
  to?: string;
  recognition?: Recognition;
  /** Carried into the profile link so the org view survives the click. */
  org?: string;
}) {
  const highlight = rank === 1 ? 'bg-gold-0/40' : '';
  return (
    <Link
      href={`/contributors/${summary.login}?period=${period}${from ? `&from=${from}` : ''}${to ? `&to=${to}` : ''}${org ? `&org=${encodeURIComponent(org)}` : ''}`}
      className={`${ROW_GRID} px-3 md:px-5 py-3 border-t border-panel hover:bg-panel/60 transition-colors group ${highlight}`}
    >
      <span><RankCell rank={rank} recognition={recognition} move={summary.move} /></span>

      <span className="flex items-center gap-2.5 md:gap-3 min-w-0">
        <Image
          src={summary.avatarUrl}
          alt=""
          width={38}
          height={38}
          unoptimized
          className="w-8 h-8 md:w-[38px] md:h-[38px] rounded-full border border-line object-cover shrink-0"
        />
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-[550] text-ink truncate group-hover:text-brand-600 transition-colors">
            {summary.name ?? summary.login}
          </span>
          <span className="block text-[12px] text-ink-soft truncate">@{summary.login}</span>
        </span>
      </span>

      <span className="flex flex-col items-end gap-0.5 shrink-0">
        <span title="Ranking score for this contributor" className="text-[11px] font-[650] text-gold-600 bg-gold-0 rounded-md px-1.5 py-0.5 tabular-nums">
          {summary.scoreMergedPRs.toFixed(1)}
        </span>
        <span title="Merged pull requests" className="md:hidden flex items-center gap-1">
          <MergeIcon className="w-3 h-3 text-success-600 shrink-0" />
          <span className="text-[12.5px] font-[650] text-success-600 tabular-nums">{summary.mergedPRs}</span>
        </span>
        {summary.avgScore !== undefined && (
          <span
            title="Average impact per merged PR — how significant the projects they contribute to tend to be, not how many PRs they've done."
            className="hidden md:block text-[9.5px] text-ink-soft tabular-nums"
          >
            impact {outOf10(impactOutOf10(summary.avgScore))}
          </span>
        )}
      </span>

      <span className="hidden lg:block text-[13px] text-ink-mid truncate">
        {summary.campus ?? <span className="text-ink-faint">—</span>}
      </span>
      <span className="hidden lg:block text-[13px] text-ink-mid truncate">
        {summary.year ?? <span className="text-ink-faint">—</span>}
      </span>

      <span className="hidden md:flex items-center gap-1.5 justify-end">
        <MergeIcon className="w-3.5 h-3.5 text-success-600 shrink-0" />
        <span className="text-[14.5px] font-[650] text-success-600 tabular-nums">{summary.mergedPRs}</span>
      </span>
      <span className="hidden md:block text-[14px] text-ink-mid tabular-nums text-right">{summary.openPRs}</span>
      <span className="hidden md:block text-[14px] text-ink-mid tabular-nums text-right">{summary.issuesCount ?? 0}</span>

      <span className="hidden md:flex justify-end">
        <svg className="w-4 h-4 text-ink-faint group-hover:text-brand-600 group-hover:translate-x-0.5 transition-all" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14" /><path d="m12 5 7 7-7 7" />
        </svg>
      </span>
    </Link>
  );
}

export function ContributorGrid({
  active,
  activeTotal,
  other,
  otherTotal,
  query,
  periodLabel,
  period,
  from,
  to,
  orgContext,
  recognitions,
}: GridProps) {
  const isOrgView = Boolean(orgContext);
  // Destructured on purpose: a `ref` prop fed from a hook's return object
  // makes the React Compiler treat every field of that object as a ref.
  const { rows: activeRows, hasMore: activeHasMore, loading: activeLoading, error: activeError, loadMore: loadMoreActive, sentinel: activeSentinel } =
    usePagedRows('active', active, activeTotal, query);
  const { rows: otherRows, hasMore: otherHasMore, loading: otherLoading, error: otherError, loadMore: loadMoreOther, sentinel: otherSentinel } =
    usePagedRows('other', other, otherTotal, query);

  const otherStudentsHeading =
    period === 'all'
      ? 'Registered, not contributing yet'
      : `No activity in the ${periodLabel}`;

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-6 pb-20 mt-6 space-y-10">
      {/* Ranked leaderboard table */}
      <div className="bg-ground border border-line rounded-2xl shadow-card overflow-hidden">
        <div className={`${ROW_GRID} px-3 md:px-5 py-3.5 bg-panel`}>
          <span className="text-[11px] font-[650] text-ink-soft tracking-[0.08em]">RANK</span>
          <span className="text-[11px] font-[650] text-ink-soft tracking-[0.08em]">NAME</span>
          <span className="flex flex-col items-end leading-tight text-[11px] font-[650] text-ink-soft tracking-[0.08em]">
            {/* The column title is the sort switch: the word shows the order in
                force, clicking it flips to the other. No icon, no extra control. */}
            <Link
              href={hrefWithSort(query, query.sort === 'impact' ? 'rating' : 'impact')}
              title={query.sort === 'impact' ? 'Sorted by impact. Click to sort by rating.' : 'Sorted by rating. Click to sort by impact.'}
              className="text-ink hover:text-brand-600 underline decoration-dotted underline-offset-4 transition-colors"
            >
              {query.sort === 'impact' ? 'IMPACT' : 'RATING'}
            </Link>
            <span className="md:hidden">MERGED</span>
          </span>
          <span className="hidden lg:block text-[11px] font-[650] text-ink-soft tracking-[0.08em]">CAMPUS</span>
          <span className="hidden lg:block text-[11px] font-[650] text-ink-soft tracking-[0.08em]">YEAR</span>
          <span className="hidden md:block text-[11px] font-[650] text-ink-soft tracking-[0.08em] text-right">MERGED</span>
          <span className="hidden md:block text-[11px] font-[650] text-ink-soft tracking-[0.08em] text-right">OPEN</span>
          <span className="hidden md:block text-[11px] font-[650] text-ink-soft tracking-[0.08em] text-right">ISSUES</span>
          <span className="hidden md:block" />
        </div>

        {activeRows.length > 0 ? (
          activeRows.map((summary) => (
            <ContributorRow
              key={summary.login}
              summary={summary}
              rank={summary.rank}
              period={period}
              from={from}
              to={to}
              org={orgContext?.login}
              recognition={recognitions?.[summary.login.toLowerCase()]}
            />
          ))
        ) : (
          <div className="flex flex-col items-center gap-2 py-14 px-6 text-center">
            <span className="w-11 h-11 rounded-xl bg-panel text-ink-faint flex items-center justify-center">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
              </svg>
            </span>
            <p className="text-ink text-sm font-[550]">
              {isOrgView
                ? `No contributors with merged PRs in ${orgContext?.name || orgContext?.login} found`
                : 'No contributors match these filters'}
            </p>
            <p className="text-ink-soft text-[13px]">
              {isOrgView
                ? 'Only contributors with merged PRs to this organization are displayed.'
                : 'Try a wider time period, or clear the search.'}
            </p>
          </div>
        )}

        {activeHasMore && (
          <div className="flex items-center justify-center gap-3 py-4 border-t border-panel">
            <span className="text-[12.5px] text-ink-soft">
              Showing {activeRows.length} of {activeTotal}
            </span>
            <button
              onClick={() => void loadMoreActive()}
              disabled={activeLoading}
              className="h-9 px-4 rounded-[10px] text-[13px] font-[550] border border-line-strong bg-ground text-ink hover:bg-panel disabled:opacity-60 transition-colors"
            >
              {activeLoading ? 'Loading…' : 'Load more'}
            </button>
            {activeError && <span className="text-[12.5px] text-error-600">{activeError}</span>}
          </div>
        )}
        <div ref={activeSentinel} aria-hidden="true" />
      </div>

      {/* Other registered members (only shown in global leaderboard mode) */}
      {!isOrgView && (
        <div>
          <div className="flex items-center gap-2.5 mb-4">
            <h2 className="text-[15px] font-[650] text-ink">{otherStudentsHeading}</h2>
            <span className="bg-panel-2 text-ink-mid text-[11.5px] px-2 py-0.5 rounded-full font-[650] tabular-nums">
              {otherTotal}
            </span>
          </div>

          {otherRows.length > 0 ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {otherRows.map((summary) => (
                  <Link
                    key={summary.login}
                    href={`/contributors/${summary.login}?period=${period}${from ? `&from=${from}` : ''}${to ? `&to=${to}` : ''}${orgContext ? `&org=${encodeURIComponent(orgContext.login)}` : ''}`}
                    className="flex items-center gap-3 bg-ground border border-line rounded-xl px-4 py-3 card-hover group"
                  >
                    <Image
                      src={summary.avatarUrl}
                      alt=""
                      width={34}
                      height={34}
                      unoptimized
                      className="w-[34px] h-[34px] rounded-full border border-line object-cover shrink-0"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-[550] text-ink truncate group-hover:text-brand-600 transition-colors">
                        {summary.name ?? summary.login}
                      </span>
                      <span className="block text-[11.5px] text-ink-soft truncate">
                        @{summary.login}
                        {summary.campus ? ` · ${summary.campus}` : ''}
                      </span>
                    </span>
                    <svg className="w-3.5 h-3.5 text-ink-faint group-hover:text-brand-600 transition-colors shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12h14" /><path d="m12 5 7 7-7 7" />
                    </svg>
                  </Link>
                ))}
              </div>
              {otherHasMore && (
                <div className="flex flex-col items-center gap-2">
                  <button
                    onClick={() => void loadMoreOther()}
                    disabled={otherLoading}
                    className="h-9 px-4 rounded-[10px] text-[13px] font-[550] border border-line-strong bg-ground text-ink hover:bg-panel disabled:opacity-60 transition-colors"
                  >
                    {otherLoading ? 'Loading…' : `Load more members (${otherRows.length} of ${otherTotal})`}
                  </button>
                  {otherError && <span className="text-[12.5px] text-error-600">{otherError}</span>}
                </div>
              )}
              <div ref={otherSentinel} aria-hidden="true" />
            </div>
          ) : (
            <div className="text-center py-8 text-ink-soft text-sm bg-ground border border-line rounded-2xl">
              No other registered members match the filters.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

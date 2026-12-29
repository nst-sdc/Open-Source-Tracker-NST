import {
  getStudentPRs,
  getStudentIssues,
  getStudentProfile,
  StudentPR,
  StudentIssue,
  FAIL_STATE_KEY,
  FailState,
} from '@/lib/github';
import Link from 'next/link';
import Image from 'next/image';
import { LogoMark } from '../../components/LogoMark';
import { EmptyEye } from '../../components/EmptyEye';
import { ShareButton } from '../ShareButton';
import { RefreshButton } from '../RefreshButton';
import { readProfileCache, writeProfileCache } from '@/lib/profile-cache';
import { getStudentsKV } from '@/lib/kv-students';
import { kvGet, kvSet } from '@/lib/kv';
import { cookies } from 'next/headers';
import { getRepoCache, prExcludedBy } from '@/lib/repo-cache';
import { repoMultiplier, legacyMultiplier, REPO_SCHEMA_VERSION, type ExclusionReason } from '@/lib/repo-score';
import { getFlaggedPRIdSet } from '@/lib/flagged';
import { PRsSection, IssuesSection } from './ContentSections';
import { SocialsCard } from './SocialsCard';
import { getSocials } from '@/lib/socials';
import { readChoices } from '@/lib/org-choices';
import { OrgChoicesCard } from './OrgChoicesCard';
import { getBadges } from '@/lib/badges';
import { getRecognitions, recognitionFor } from '@/lib/recognitions';
import { KIND_LABEL } from '@/lib/recognition-types';
import { ContributionChart, periodRange } from '../ContributionChart';

async function queueBackgroundRefresh(username: string) {
  try {
    const queue = await kvGet<string[]>('refresh_queue') || [];
    if (!queue.some(u => u.toLowerCase() === username.toLowerCase())) {
      queue.push(username);
      await kvSet('refresh_queue', queue);
    }
  } catch (err) {
    console.error('Failed to queue background refresh for:', username, err);
  }
}

export const revalidate = 3600;

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  return { title: `${username} — Opensource Tracker` };
}

type Tab = 'prs' | 'merged' | 'open' | 'issues';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function filterByPeriod<T extends { created_at: string }>(
  items: T[],
  period?: string,
  from?: string,
  to?: string
): T[] {
  const range = periodRange(period, from, to);
  if (!range) return items;

  return items.filter((item) => {
    const time = new Date(item.created_at).getTime();
    return time >= range.min && time <= range.max;
  });
}

/* Narrows a profile to one organisation's repositories, so arriving here from
   the org leaderboard keeps the context you clicked from. Deliberately the same
   shape as filterByPeriod: it filters rather than reorders, and clearing it
   restores everything -- matching how the period filter already behaves. */
function filterByOrg<T extends { repository_url?: string }>(items: T[], org?: string): T[] {
  if (!org) return items;
  const target = org.trim().toLowerCase();
  if (!target) return items;
  return items.filter((item) => {
    if (!item.repository_url) return false;
    const owner = item.repository_url
      .replace('https://api.github.com/repos/', '')
      .split('/')[0];
    return owner?.toLowerCase() === target;
  });
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function ContributorPage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ tab?: string; period?: string; from?: string; to?: string; org?: string }>;
}) {
  const [{ username }, { tab: rawTab, period, from, to, org }, students] = await Promise.all([
    params,
    searchParams,
    getStudentsKV(),
  ]);
  const student = students.find((s) => s.github.toLowerCase() === username.toLowerCase());
  const tab: Tab = rawTab === 'issues' ? 'issues' : rawTab === 'merged' ? 'merged' : rawTab === 'open' ? 'open' : 'prs';

  let profile = null;
  let allPRs: StudentPR[] = [];
  let issues: StudentIssue[] = [];
  let cachedAt: string | null = null;
  // Set when a sync was actually attempted (live, for logged-in viewers) and
  // failed outright — distinct from simply "not synced yet" — so the
  // initializing page can tell a visitor the truth instead of always saying
  // "check back in a few minutes" for profiles that will never resolve.
  let syncFailed = false;

  // Detect if user is logged in — logged-in users use their own OAuth token
  // (personal 5,000 req/hr quota) so live fetches are safe for them.
  let userLoggedIn = false;
  try {
    const cookieStore = await cookies();
    userLoggedIn = !!cookieStore.get('github_oauth_token')?.value;
  } catch { /* outside request context */ }

  const cached = await readProfileCache(username);
  if (cached) {
    // 1. Always serve cached content instantly
    profile = cached.profile;
    allPRs = cached.prs;
    issues = cached.issues;
    cachedAt = cached.cachedAt;

    // 2. Cache stale (>2hrs) — logged-in users get an immediate live re-fetch;
    //    anonymous users are queued for the background worker.
    // This is an async Server Component: it runs once per request on the
    // server and never re-renders, and cache age is precisely a function of
    // "now". react-hooks/purity targets client components, where an impure
    // call would drift between renders.
    // eslint-disable-next-line react-hooks/purity
    const ageMs = Date.now() - new Date(cached.cachedAt).getTime();
    if (ageMs > 2 * 60 * 60 * 1000) {
      if (userLoggedIn) {
        // Live refresh using their token — fire-and-forget, don't block render
        Promise.all([
          getStudentProfile(username),
          getStudentPRs(username),
          getStudentIssues(username),
        ]).then(([freshProfile, freshPRs, freshIssues]) => {
          if (freshProfile && freshPRs !== null && freshIssues !== null) {
            writeProfileCache(username, freshProfile, freshPRs, freshIssues);
          }
        }).catch(() => { /* rate limit or network error — silently fall back to cached */ });
      } else {
        queueBackgroundRefresh(username);
      }
    }
  } else {
    // 3. No cache at all.
    if (userLoggedIn) {
      // Logged-in: fetch synchronously with their token so they see real data immediately.
      try {
        const [freshProfile, rawPRs, freshIssues] = await Promise.all([
          getStudentProfile(username),
          getStudentPRs(username),
          getStudentIssues(username),
        ]);
        if (freshProfile && rawPRs !== null && freshIssues !== null) {
          profile = freshProfile;
          issues = freshIssues;

          const repoCache = await getRepoCache();
          const flagged = await getFlaggedPRIdSet();

          allPRs = rawPRs.filter(pr => {
            if (!pr.repository_url) return true;
            const repo = pr.repository_url.replace('https://api.github.com/repos/', '');
            const key = `${repo}#${pr.number}`;

            if (flagged.has(key)) return false;
            if (prExcludedBy(repoCache[repo], pr.pull_request?.merged_at)) return false;

            return true;
          });

          await writeProfileCache(username, freshProfile, allPRs, freshIssues);
          cachedAt = new Date().toISOString();
        } else {
          // We actually made the live calls and one came back empty/failed —
          // not "not synced yet," a real failure just happened right here.
          syncFailed = true;
        }
      } catch (err) {
        console.error(`Logged-in live fetch failed for ${username}:`, err);
        syncFailed = true;
        queueBackgroundRefresh(username);
      }
    } else {
      // Anonymous: queue background refresh, show initializing state — unless
      // the background worker has already attempted (and failed on) this
      // student at least once (see refresh_fail_state in lib/github.ts), in
      // which case "check back in a few minutes" would just be misleading —
      // it's still retried on the normal cycle, just not about to resolve
      // in the next few minutes the way a genuinely-new student would.
      queueBackgroundRefresh(username);
      try {
        const failState = await kvGet<FailState>(FAIL_STATE_KEY);
        if (failState?.[username.toLowerCase()]) {
          syncFailed = true;
        }
      } catch { /* fail open to the normal "queued" message */ }
    }
  }

  // Show a clean "initializing" page for uncached profiles visited by anonymous users
  if (!profile) {
    return (
      <main className="min-h-screen bg-panel flex items-center justify-center px-4">
        <div className="text-center max-w-md bg-ground border border-line rounded-2xl shadow-card p-8">
          {syncFailed ? (
            <div className="w-14 h-14 rounded-xl bg-brand-0 flex items-center justify-center mx-auto mb-5">
              <svg className="w-6 h-6 text-warning-600" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4" /><path strokeLinecap="round" strokeLinejoin="round" d="M12 17h.01" /><path strokeLinecap="round" strokeLinejoin="round" d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              </svg>
            </div>
          ) : (
            <div className="mb-2"><EmptyEye searching /></div>
          )}
          <h1 className="text-lg font-[650] text-ink mb-2">
            {syncFailed ? "Couldn't sync this profile" : 'Profile initializing'}
          </h1>
          <p className="text-sm text-ink-soft leading-relaxed mb-6">
            {syncFailed ? (
              <>
                We couldn&apos;t fetch data for <span className="font-[600] text-ink">@{username}</span> from
                GitHub. This usually means the account is private, restricted, or doesn&apos;t exist. We&apos;ll keep
                retrying periodically — if this is your profile, check that it&apos;s public on GitHub.
              </>
            ) : (
              <>
                We haven&apos;t pulled <span className="font-[600] text-ink">@{username}</span>&apos;s
                contributions from GitHub yet. It usually takes a few minutes — check back shortly
                and the profile will be here.
              </>
            )}
          </p>
          <a
            href={`https://github.com/${username}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 h-10 px-4 rounded-[11px] bg-ground border border-line-strong hover:bg-panel text-ink text-sm font-[550] transition-colors"
          >
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
            </svg>
            View on GitHub
          </a>
        </div>
      </main>
    );
  }

  const repoCache = await getRepoCache();
  const flagged = await getFlaggedPRIdSet();

  // Strip out spam PRs so they don't even appear on the profile page
  const validPRs = allPRs.filter(pr => {
    if (!pr.repository_url) return true;
    const repo = pr.repository_url.replace('https://api.github.com/repos/', '');
    const key = `${repo}#${pr.number}`;

    if (flagged.has(key)) return false;
    if (prExcludedBy(repoCache[repo], pr.pull_request?.merged_at)) return false;

    return true;
  });

  // Merged PRs the gate leaves out, by reason. Shown as one line under the
  // counters, never as a list: the counters are the message on a quality
  // tracker, and the line only explains them.
  const notCounted = new Map<ExclusionReason | 'flagged', number>();
  for (const pr of allPRs) {
    const mergedAt = pr.pull_request?.merged_at;
    if (!mergedAt || !pr.repository_url) continue;
    const repo = pr.repository_url.replace('https://api.github.com/repos/', '');
    const why = flagged.has(`${repo}#${pr.number}`) ? 'flagged' : prExcludedBy(repoCache[repo], mergedAt);
    if (why) notCounted.set(why, (notCounted.get(why) ?? 0) + 1);
  }
  const notCountedTotal = [...notCounted.values()].reduce((a, b) => a + b, 0);
  const NOT_COUNTED_LABEL: Record<ExclusionReason | 'flagged', string> = {
    'under-star-minimum': 'in repos under the star minimum',
    'no-audience': 'in repos with no audience and no releases',
    'nst-internal': 'into NST\'s own repos',
    peer: 'into another student\'s repos',
    practice: 'into practice repos',
    fork: 'into forks',
    archived: 'into archived repos',
    dead: 'into repos that no longer exist',
    flagged: 'flagged by an admin',
  };
  const notCountedParts = [...notCounted.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([why, n]) => `${n} ${NOT_COUNTED_LABEL[why]}`);
  const filteredPRs = filterByOrg(filterByPeriod(validPRs, period, from, to), org);
  const filteredIssues = filterByOrg(filterByPeriod(issues, period, from, to), org);

  const counts = {
    prs: filteredPRs.length,
    mergedPRs: filteredPRs.filter(pr => pr.pull_request?.merged_at).length,
    openPRs: filteredPRs.filter(pr => pr.state === 'open').length,
    issues: filteredIssues.length,
  };

  const prs = tab === 'merged' ? filteredPRs.filter(pr => pr.pull_request?.merged_at)
            : tab === 'open'   ? filteredPRs.filter(pr => pr.state === 'open')
            : filteredPRs;

  const badges = getBadges(validPRs, repoCache);
  const recognition = recognitionFor(await getRecognitions(), username);

  // Per-PR Impact: the project multiplier M of the repo each PR went into,
  // computed once per distinct repo and shown out of 10 (lib/display-scale).
  // Points are 10·M^0.75·E with repeat PRs into the same repo decayed and any
  // single repo capped at 40% of the total, so the badge is the project's
  // worth, not a share of the score.
  // eslint-disable-next-line react-hooks/purity -- async Server Component, see above.
  const nowMs = Date.now();
  const viewedLogin = username.toLowerCase();
  const repoWeights: Record<string, number> = {};
  for (const pr of prs) {
    if (!pr.repository_url) continue;
    const repo = pr.repository_url.replace('https://api.github.com/repos/', '');
    if (repo in repoWeights) continue;
    const entry = repoCache[repo];
    if (entry?.signals && entry.schemaVersion === REPO_SCHEMA_VERSION) {
      const selfOwned = repo.split('/')[0]?.toLowerCase() === viewedLogin;
      repoWeights[repo] = repoMultiplier(entry.signals, nowMs, { selfOwned });
    } else if (entry) {
      repoWeights[repo] = legacyMultiplier(entry.stars);
    } else {
      repoWeights[repo] = 1;
    }
  }

  // Contact links the student chose to share (lib/socials.ts). Public; the
  // owner edits them in place on this page.
  const socials = await getSocials(profile.login);
  // The organisations this person chose on the organisations page (lib/org-choices.ts). Public, like the links.
  const chosenOrgs = (await readChoices(profile.login)).choices?.orgs ?? [];

  return (
    <main className="min-h-screen bg-panel">
      {/* Back nav */}
      <div className="max-w-4xl mx-auto px-4 md:px-6 pt-7">
        <Link
          href={`/contributors${period ? `?period=${period}` : ''}${from ? `&from=${from}` : ''}${to ? `&to=${to}` : ''}`}
          className="inline-flex items-center gap-2 text-ink-soft hover:text-ink transition-colors text-[13.5px] font-[500]"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Leaderboard
        </Link>
      </div>

      {/* Identity card */}
      <div className="relative max-w-4xl mx-auto px-4 md:px-6 pt-4">
        {/* The tracker's eye, peeking over the card and keeping watch on the profile picture. */}
        <span className="logo-peek logo-peek-profile" aria-hidden="true">
          <LogoMark far={320} watch="[data-eye-watch]" className="logo-mark-hero logo-peek-mark h-[72px] w-[72px]" label="" />
        </span>
        <div className="relative bg-ground border border-line rounded-2xl shadow-card p-6 md:p-7">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
            {/* Avatar */}
            <Image src={profile.avatar_url} alt={profile.login} width={96} height={96} unoptimized data-eye-watch
              className="w-24 h-24 rounded-full border-[3px] border-line object-cover shrink-0" />

            <div className="flex-1 text-center sm:text-left min-w-0">
              <div className="flex items-center gap-2.5 justify-center sm:justify-start flex-wrap">
                <h1 className="text-[26px] font-[650] tracking-[-0.01em] text-ink">{profile.name ?? profile.login}</h1>
                {counts.mergedPRs > 0 && counts.mergedPRs <= 5 && (
                  <span
                    title="Has had between one and five pull requests accepted so far."
                    className="text-[11.5px] font-[600] px-2.5 py-1 rounded-full bg-success-0 text-success-600 cursor-help"
                  >
                    New contributor
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 justify-center sm:justify-start flex-wrap mt-1">
                <p className="text-ink-soft text-sm">@{profile.login}</p>
                {(student?.campus || student?.year) && (
                  <>
                    <span className="w-1 h-1 rounded-full bg-line-heavy" />
                    <p className="text-ink-soft text-sm">
                      {[student?.campus, student?.year].filter(Boolean).join(' · ')}
                    </p>
                  </>
                )}
              </div>

              {profile.bio && <p className="text-ink-mid text-sm mt-3 max-w-lg leading-relaxed">{profile.bio}</p>}

              {/* Wall of Fame: programmes, conferences, and their own projects */}
              {recognition && recognition.items.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5 justify-center sm:justify-start">
                  {recognition.items.map((item) => {
                    const chip = (
                      <>
                        <svg className="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="m12 2.6 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3-5.8 3 1.1-6.5L2.6 9.4l6.5-.9L12 2.6Z" />
                        </svg>
                        {item.label}
                        <span className="sr-only"> — {KIND_LABEL[item.kind]}</span>
                      </>
                    );
                    const base =
                      'inline-flex items-center gap-1.5 text-[11.5px] font-[600] text-brand-600 bg-brand-0 border border-brand-100 px-2.5 py-1 rounded-full';

                    return item.url ? (
                      <a
                        key={item.label}
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`${base} hover:bg-brand-100 hover:border-brand-400 transition-colors`}
                      >
                        {chip}
                        <svg className="w-2.5 h-2.5 shrink-0 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M7 17 17 7M9 7h8v8" />
                        </svg>
                      </a>
                    ) : (
                      <span key={item.label} className={base}>{chip}</span>
                    );
                  })}
                </div>
              )}

              {/* What this contributor's merged work shows */}
              {badges.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-4 justify-center sm:justify-start">
                  {badges.map((b) => (
                    <span
                      key={b.id}
                      title={b.desc}
                      className="inline-flex items-center text-[11.5px] font-[550] text-ink-mid bg-panel-2 px-2.5 py-1 rounded-full cursor-help"
                    >
                      {b.name}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-4 mt-4 justify-center sm:justify-start text-[13px] text-ink-soft">
                {profile.company && (
                  <span className="flex items-center gap-1.5">
                    <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 16 16">
                      <path d="M1.75 16A1.75 1.75 0 0 1 0 14.25V1.75C0 .784.784 0 1.75 0h8.5C11.216 0 12 .784 12 1.75v5.5a.75.75 0 0 1-1.5 0v-5.5a.25.25 0 0 0-.25-.25h-8.5a.25.25 0 0 0-.25.25v12.5c0 .138.112.25.25.25h3.75a.75.75 0 0 1 0 1.5H1.75z" />
                    </svg>
                    {profile.company}
                  </span>
                )}
                {profile.location && (
                  <span className="flex items-center gap-1.5">
                    <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 16 16">
                      <path d="M8 0a5 5 0 0 0-5 5c0 2.76 2.5 4.9 5 8 2.5-3.1 5-5.24 5-8a5 5 0 0 0-5-5zm0 7a2 2 0 1 1 0-4 2 2 0 0 1 0 4z" />
                    </svg>
                    {profile.location}
                  </span>
                )}
                <a href={profile.html_url} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-1.5 font-[500] hover:text-brand-600 transition-colors">
                  <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 16 16">
                    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
                  </svg>
                  GitHub profile
                </a>
              </div>

              <SocialsCard username={profile.login} initial={socials} />
              <OrgChoicesCard orgs={chosenOrgs} />

              {/* Actions: Share + Refresh */}
              <div className="mt-5 flex flex-wrap items-center gap-3 justify-center sm:justify-start">
                <ShareButton
                  username={profile.login}
                  displayName={profile.name ?? profile.login}
                  avatarUrl={profile.avatar_url}
                  mergedCount={counts.mergedPRs}
                  totalCount={counts.prs}
                  badges={badges}
                />
                <RefreshButton cachedAt={cachedAt} username={profile.login} />
              </div>
            </div>
          </div>
        </div>

        {/* The stat cards double as the tabs for the list further down */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
          {[
            { tabId: 'prs',    label: 'Total PRs', hint: 'Every pull request',            value: counts.prs,       num: 'text-ink',         bar: 'bg-ink'         },
            { tabId: 'merged', label: 'Merged',    hint: 'Accepted into the project',     value: counts.mergedPRs, num: 'text-success-600', bar: 'bg-success-500' },
            { tabId: 'open',   label: 'Open',      hint: 'Still awaiting a decision',     value: counts.openPRs,   num: 'text-brand-600',   bar: 'bg-brand-500'   },
            { tabId: 'issues', label: 'Issues',    hint: 'Bugs and ideas reported',       value: counts.issues,    num: 'text-violet-600',  bar: 'bg-violet-500'  },
          ].map(({ tabId, label, hint, value, num, bar }) => {
            const active = tab === tabId;
            return (
              <Link
                key={tabId}
                title={hint}
                aria-current={active ? 'page' : undefined}
                href={`/contributors/${username}?tab=${tabId}${period ? `&period=${period}` : ''}${from ? `&from=${from}` : ''}${to ? `&to=${to}` : ''}`}
                className={`relative overflow-hidden rounded-2xl px-4 pt-4 pb-3.5 text-center transition-all border bg-ground ${
                  active
                    ? 'bg-ground border-line-heavy shadow-card-hover'
                    : 'bg-ground border-line shadow-card hover:border-line-heavy'
                }`}
              >
                <span className={`absolute inset-x-0 top-0 h-[3px] ${active ? bar : 'bg-transparent'}`} />
                <div className={`text-[27px] leading-none font-[650] ${num}`}>{value}</div>
                <div className={`text-xs mt-1.5 ${active ? 'text-ink-mid font-[600]' : 'text-ink-soft'}`}>{label}</div>
              </Link>
            );
          })}
        </div>
        {notCountedTotal > 0 && (
          <p className="text-xs text-ink-soft mt-2" title="Merged pull requests into repositories the tracker does not count. See the scoring notes for the rules.">
            {notCountedTotal} merged {notCountedTotal === 1 ? 'PR' : 'PRs'} not counted · {notCountedParts.join(' · ')}
          </p>
        )}
      </div>

      {/* Active period filter banner */}
      {period && period !== 'all' && (
        <div className="max-w-4xl mx-auto px-4 md:px-6 mt-4">
          <div className="bg-brand-0 rounded-2xl px-5 py-3.5 text-sm text-brand-700 flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <span className="live-dot w-1.5 h-1.5 rounded-full bg-brand-500 flex-shrink-0" />
              Showing activity filtered by:{' '}
              <strong className="font-[650]">
                {period === 'custom'
                  ? from && to
                    ? `${from} to ${to}`
                    : from
                    ? `since ${from}`
                    : to
                    ? `up to ${to}`
                    : 'a custom range'
                  : period === '1day'
                  ? 'last 24 hours'
                  : period === 'week'
                  ? 'last 7 days'
                  : period === 'month'
                  ? 'last 30 days'
                  : `last ${period.replace('months', ' months').replace('year', 'year')}`}
              </strong>
            </span>
            <Link
              href={`/contributors/${username}${rawTab ? `?tab=${rawTab}` : ''}`}
              className="bg-ground hover:bg-brand-0 border border-brand-100 px-3.5 py-1.5 rounded-[9px] transition-colors text-xs font-[650] text-brand-600"
            >
              Clear filter
            </Link>
          </div>
        </div>
      )}

      {/* An org filter narrows this profile to one organisation's repos. Without
          a visible, clearable marker it just looks like the person has far
          fewer contributions than they do. */}
      {org && (
        <div className="max-w-4xl mx-auto px-4 md:px-6 mt-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-brand-0 border border-brand-100 rounded-xl px-4 py-2.5">
            <p className="text-[13px] text-ink-mid">
              Showing contributions to{' '}
              <span className="font-[650] text-brand-600">{org}</span> only
              {counts.prs === 0 && ' — none found in this period'}
            </p>
            <Link
              href={`/contributors/${username}?period=${period ?? 'all'}${from ? `&from=${from}` : ''}${to ? `&to=${to}` : ''}${tab !== 'prs' ? `&tab=${tab}` : ''}`}
              className="text-[12.5px] font-[550] text-brand-600 hover:underline whitespace-nowrap"
            >
              Show all contributions
            </Link>
          </div>
        </div>
      )}

      {/* Contribution history */}
      <div className="max-w-4xl mx-auto px-4 md:px-6 mt-4">
        <ContributionChart prs={filteredPRs} period={period} from={from} to={to} nowMs={nowMs} />
      </div>

      {/* Content */}
      <div className="max-w-4xl mx-auto px-4 md:px-6 mt-6 pb-20">
        {tab !== 'issues' && <PRsSection key={tab} prs={prs} repoWeights={repoWeights} />}
        {tab === 'issues' && <IssuesSection key={tab} issues={filteredIssues} />}
      </div>
    </main>
  );
}

// ─── Helpers for Visual Chart and Badges ─────────────────────────────────────

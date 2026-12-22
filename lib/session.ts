/**
 * lib/session.ts
 *
 * The one place that answers "who is calling?".
 *
 * Before this module, callers derived identity from the `github_username`
 * cookie. That cookie is client-supplied, so anyone could send
 *
 *   Cookie: github_oauth_token=anything; github_username=<victim>
 *
 * and be treated as <victim> — enough to read another student's standing
 * through the agent, and enough to reset their own per-user rate limits by
 * rotating one string. The fix is structural, not a patch: the login now
 * comes only from GitHub's own answer to `GET /user` for the presented
 * token. There is no code path here that reads a name out of a cookie.
 *
 * The result is a discriminated union rather than `string | null` so that
 * callers cannot accidentally collapse "not signed in" (a 401) into
 * "GitHub is unreachable" (a 503). Getting that distinction wrong is how a
 * provider outage turns into every student being silently signed out.
 */
import { createHash } from 'node:crypto';
import { cookies } from 'next/headers';
import { kvDel, kvGet, kvSet } from './kv';
import { checkRateLimit, getClientIp } from './rate-limit';

export const SESSION_COOKIE = 'github_oauth_token';

/** How long a verified identity is trusted without re-asking GitHub. */
export const VIEWER_CACHE_TTL_SECONDS = 10 * 60;
/** Rejections are cached far more briefly — a student who just signed in
 *  must not be told "expired" for ten minutes because of one stale 401. */
export const INVALID_CACHE_TTL_SECONDS = 60;

/** Cache-miss validations allowed per IP per hour. Skipped for 'unknown'. */
// Sized for a campus: every student on one NAT address shares this bucket,
// and an active student re-validates once per VIEWER_CACHE_TTL_SECONDS, so
// a thousand students on one address need ~6,000 checks an hour. Token
// rotation from one address is still capped, just not at lecture-hall size.
const AUTH_CHECK_PER_IP_HOURLY = 6000;
/** Global backstop on cache-miss validations per day. */
// 3,000 active students at six re-validations an hour over a school day
// is well over 100,000; the old 5,000 would have locked everyone out by
// the first break. Override with AUTH_CHECK_DAILY_BUDGET.
const AUTH_CHECK_DAILY_DEFAULT = 200_000;

export interface Viewer {
  /** GitHub's immutable numeric account id. Rate limits key on this, never
   *  on the login — a username rename must not mint fresh quota. */
  id: number;
  login: string;
  name: string;
  avatarUrl: string;
}

export type SessionResult =
  | { status: 'authenticated'; viewer: Viewer }
  | { status: 'anonymous' } // no cookie presented
  | { status: 'invalid' } // GitHub said 401: expired, revoked, or forged
  | { status: 'unavailable' }; // 403 / 5xx / timeout / network — we do not know

type CachedSession = { v: 1; viewer: Viewer } | { v: 1; invalid: true };

function authCheckDailyBudget(): number {
  const raw = Number(process.env.AUTH_CHECK_DAILY_BUDGET);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : AUTH_CHECK_DAILY_DEFAULT;
}

/**
 * Cache key for a token. Plain SHA-256, no pepper: a keyed hash would only
 * matter if the KV contents were the threat, and this same KV already
 * stores plaintext OAuth tokens under `github_token_pool`. Adding a secret
 * here would buy nothing while costing an env var and a rollout step.
 * The token itself is never stored — only the digest, as a lookup handle.
 */
export function viewerCacheKey(token: string): string {
  return `ghid:${createHash('sha256').update(token).digest('hex')}`;
}

/** How long the last confirmed identity is kept as a fallback for when GitHub
 *  cannot be asked (timeouts, network failures, GitHub outages, spend guards).
 *  Matches the session cookie's own lifetime, so a signed-in student stays
 *  signed in for as long as their cookie does, as on most sites. */
export const LAST_KNOWN_TTL_SECONDS = 30 * 24 * 60 * 60;

/** Key for the long-lived fallback identity of a token. Same digest, different prefix. */
export function lastKnownKey(token: string): string {
  return `ghid-last:${viewerCacheKey(token).slice('ghid:'.length)}`;
}

/** Records a fresh identity: briefly as the trusted cache, and for the cookie's lifetime as the fallback. */
async function rememberViewer(token: string, viewer: Viewer): Promise<void> {
  await Promise.all([
    kvSet<CachedSession>(viewerCacheKey(token), { v: 1, viewer }, VIEWER_CACHE_TTL_SECONDS).catch(() => {}),
    kvSet<CachedSession>(lastKnownKey(token), { v: 1, viewer }, LAST_KNOWN_TTL_SECONDS).catch(() => {}),
  ]);
}

/**
 * When GitHub cannot be asked, keep the student signed in as whoever this
 * token last proved to be. Only a real 401 (handled before this) or signing
 * out ends a session; a timeout or an outage never does. With no earlier
 * proof for this token, the answer stays "we do not know".
 */
async function unavailableOr(token: string): Promise<SessionResult> {
  try {
    const last = await kvGet<CachedSession>(lastKnownKey(token));
    if (last && last.v === 1 && 'viewer' in last && typeof last.viewer?.id === 'number' && last.viewer.login) {
      return { status: 'authenticated', viewer: last.viewer };
    }
  } catch {
    // KV unreachable as well: nothing to fall back on.
  }
  return { status: 'unavailable' };
}

/**
 * A cheap sanity filter so obviously-junk cookies never reach GitHub. This
 * is cost control, not a security control: anything plausible-looking still
 * goes to GitHub and is rejected there. Deliberately permissive about the
 * prefix, because GitHub has shipped ghp_/gho_/ghu_/ghs_/github_pat_ over
 * the years and the local dev shortcut injects whatever GITHUB_TOKEN holds.
 */
function isPlausibleToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{20,255}$/.test(token);
}

function toViewer(data: unknown): Viewer | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as { id?: unknown; login?: unknown; name?: unknown; avatar_url?: unknown };
  if (typeof d.id !== 'number' || !Number.isFinite(d.id)) return null;
  if (typeof d.login !== 'string' || d.login.length === 0 || d.login.length > 39) return null;
  return {
    id: d.id,
    login: d.login,
    name: typeof d.name === 'string' && d.name.trim() ? d.name.slice(0, 80) : d.login,
    avatarUrl: typeof d.avatar_url === 'string' && d.avatar_url.startsWith('https://') ? d.avatar_url : '',
  };
}

/** The account id GitHub names in a primary-rate-limit refusal:
 *  "API rate limit exceeded for user ID 583231. ..." */
export function rateLimitedUserId(body: unknown): number | null {
  if (!body || typeof body !== 'object') return null;
  const message = (body as { message?: unknown }).message;
  if (typeof message !== 'string') return null;
  const m = /\buser ID (\d{1,12})\b/i.exec(message);
  return m ? Number(m[1]) : null;
}

/** Reads a profile by immutable id with the system token. Null when there is
 *  no system token, the system token is itself out of quota, or the answer
 *  does not describe that very id. */
async function lookupViewerById(id: number): Promise<Viewer | null> {
  const systemToken = process.env.GITHUB_TOKEN;
  if (!systemToken) return null;
  try {
    const res = await fetch(`https://api.github.com/user/${id}`, {
      headers: {
        Accept: 'application/vnd.github.v3+json',
        Authorization: `Bearer ${systemToken}`,
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    const viewer = toViewer(await res.json().catch(() => null));
    return viewer && viewer.id === id ? viewer : null;
  } catch {
    return null;
  }
}

/**
 * The raw session token, for server-to-server GitHub calls made *on behalf
 * of the caller*. Deliberately a separate function from getViewer(): the
 * Viewer object gets passed around and occasionally serialized into
 * responses, and a token must never ride along on it.
 *
 * Callers must treat a non-null return as "the caller presented this" — not
 * as "this is valid". Check getViewer() first.
 */
export async function getViewerToken(): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    return cookieStore.get(SESSION_COOKIE)?.value ?? null;
  } catch {
    // cookies() throws outside a request scope (e.g. static rendering).
    return null;
  }
}

/** Drops a cached identity immediately — used by logout so signing out is
 *  not followed by up to VIEWER_CACHE_TTL_SECONDS of continued access. */
export async function invalidateViewerCache(token: string): Promise<void> {
  try {
    await kvDel(viewerCacheKey(token));
    await kvDel(lastKnownKey(token));
  } catch {
    // Best-effort: logout must succeed even when KV is unreachable.
  }
}

/**
 * Resolves the caller's GitHub identity from the session cookie.
 *
 * @param request passed by Route Handlers so cache-miss validations can be
 *   bucketed per IP. Server Components omit it; the global ceiling still
 *   applies.
 */
export async function getViewer(request?: Request): Promise<SessionResult> {
  const token = await getViewerToken();
  if (!token) return { status: 'anonymous' };
  if (!isPlausibleToken(token)) return { status: 'invalid' };

  const key = viewerCacheKey(token);

  try {
    const cached = await kvGet<CachedSession>(key);
    if (cached && cached.v === 1) {
      if ('invalid' in cached) return { status: 'invalid' };
      const { id, login } = cached.viewer;
      if (typeof id === 'number' && typeof login === 'string' && login) {
        return { status: 'authenticated', viewer: cached.viewer };
      }
    }
  } catch {
    // A KV read failure must not deny a signed-in student: fall through to
    // asking GitHub directly, which is the authoritative answer anyway.
  }

  // Spend guards, checked before the network call. An attacker rotating
  // tokens defeats the negative cache (every value is a fresh key), so the
  // real brake is here. Fail-closed to `unavailable`: 503 is honest about
  // "we could not check", where 401 would wrongly accuse the student.
  if (request) {
    // 'unknown' is one shared bucket for everyone behind a proxy that strips
    // forwarding headers — and NST students all share a campus NAT — so
    // bucketing it would lock out a whole lecture theatre at once.
    const ip = getClientIp(request);
    if (ip !== 'unknown') {
      const perIp = await checkRateLimit(`rl:authcheck:ip:${ip}`, AUTH_CHECK_PER_IP_HOURLY, 60 * 60);
      if (!perIp.allowed) {
        console.warn(`[session] auth-check IP budget exhausted for ${ip}`);
        return unavailableOr(token);
      }
    }
  }
  const global = await checkRateLimit('rl:authcheck:global', authCheckDailyBudget(), 24 * 60 * 60);
  if (!global.allowed) {
    console.error('[session] global auth-check budget exhausted — refusing to validate');
    return unavailableOr(token);
  }

  let res: Response;
  try {
    res = await fetch('https://api.github.com/user', {
      headers: {
        Accept: 'application/vnd.github.v3+json',
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
  } catch (error) {
    console.error('[session] GitHub /user request failed:', error);
    return unavailableOr(token);
  }

  // Only an explicit 401 means "this token is bad". GitHub answers 403 for
  // secondary rate limits and abuse detection, and treating that as
  // `invalid` would delete a valid student's cookie *and* evict their token
  // from the shared refresh pool — degrading the whole pipeline because
  // GitHub was briefly grumpy.
  if (res.status === 401) {
    await kvSet<CachedSession>(key, { v: 1, invalid: true }, INVALID_CACHE_TTL_SECONDS).catch(() => {});
    await kvDel(lastKnownKey(token)).catch(() => {});
    return { status: 'invalid' };
  }
  if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') {
    // The student's own hourly quota is spent — but GitHub only charges a
    // per-user quota *after* it has authenticated the token, and the refusal
    // names the account id. The token is therefore valid, and the profile
    // can be read with the system token instead, which has its own quota.
    // Without this, a student whose quota is drained (by the shared refresh
    // pool, or by their own tooling) could not sign in at all.
    const id = rateLimitedUserId(await res.json().catch(() => null));
    const viewer = id === null ? null : await lookupViewerById(id);
    if (viewer) {
      await rememberViewer(token, viewer);
      return { status: 'authenticated', viewer };
    }
    console.warn('[session] GitHub /user rate-limited and the by-id lookup could not confirm the viewer');
    return unavailableOr(token);
  }
  if (!res.ok) {
    console.warn(`[session] GitHub /user returned ${res.status}; treating as unavailable`);
    return unavailableOr(token);
  }

  const viewer = toViewer(await res.json().catch(() => null));
  if (!viewer) {
    console.error('[session] GitHub /user returned an unrecognized body');
    return unavailableOr(token);
  }

  await rememberViewer(token, viewer);
  return { status: 'authenticated', viewer };
}

/**
 * Session tests. These are the regression suite for the impersonation bug:
 * a forged `github_username` cookie used to be believed outright.
 *
 * Hermetic — `next/headers` is mocked, `fetch` is stubbed, and the KV layer
 * falls back to disk with keys derived from per-test unique tokens, so no
 * two tests can collide and nothing touches the network.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const cookieJar = new Map<string, string>();

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = cookieJar.get(name);
      return value === undefined ? undefined : { name, value };
    },
  }),
}));

import {
  getViewer,
  getViewerToken,
  invalidateViewerCache,
  rateLimitedUserId,
  viewerCacheKey,
  VIEWER_CACHE_TTL_SECONDS,
  LAST_KNOWN_TTL_SECONDS,
} from './session';
import { kvDel, kvGet } from './kv';

/** A syntactically plausible token, unique per test so cache keys never collide. */
const freshToken = (label: string) =>
  `gho_${label.replace(/[^A-Za-z0-9]/g, '')}${Date.now()}${Math.floor(Math.random() * 1e9)}`;

const GITHUB_USER = {
  id: 583231,
  login: 'octocat',
  name: 'The Octocat',
  avatar_url: 'https://avatars.githubusercontent.com/u/583231?v=4',
};

let fetchMock: ReturnType<typeof vi.fn>;

function respondWith(status: number, body: unknown = {}) {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );
}

beforeEach(() => {
  cookieJar.clear();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('getViewer — the impersonation regression', () => {
  it('IGNORES the github_username cookie and uses GitHub’s answer', async () => {
    // This is verbatim the shape of the working exploit: a junk token plus a
    // victim's name. Before lib/session.ts existed, the victim's name was
    // simply believed, and login-gated tools ran as them.
    const token = freshToken('forged');
    cookieJar.set('github_oauth_token', token);
    cookieJar.set('github_username', 'sarthak-gupta229');
    respondWith(200, GITHUB_USER);

    const result = await getViewer();

    expect(result.status).toBe('authenticated');
    if (result.status !== 'authenticated') return;
    expect(result.viewer.login).toBe('octocat');
    expect(result.viewer.login).not.toBe('sarthak-gupta229');
    expect(result.viewer.id).toBe(583231);
  });

  it('rejects the forged cookie outright once GitHub says 401', async () => {
    cookieJar.set('github_oauth_token', 'totally_fake_not_a_real_token');
    cookieJar.set('github_username', 'sarthak-gupta229');
    respondWith(401, { message: 'Bad credentials' });

    expect((await getViewer()).status).toBe('invalid');
  });

  it('never reports a viewer built from cookie data alone', async () => {
    cookieJar.set('github_username', 'sarthak-gupta229');
    // No token cookie at all.
    const result = await getViewer();
    expect(result.status).toBe('anonymous');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('getViewer — states', () => {
  it('is anonymous with no cookie and makes no network call', async () => {
    const result = await getViewer();
    expect(result.status).toBe('anonymous');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects an implausible token without asking GitHub', async () => {
    cookieJar.set('github_oauth_token', 'short');
    expect((await getViewer()).status).toBe('invalid');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps 403 to unavailable, NOT invalid', async () => {
    // A secondary-rate-limit 403 must never be read as "your token is bad":
    // that would delete a valid student's cookie and evict their token from
    // the shared refresh pool.
    cookieJar.set('github_oauth_token', freshToken('forbidden'));
    respondWith(403, { message: 'API rate limit exceeded' });
    expect((await getViewer()).status).toBe('unavailable');
  });

  it('signs in a student whose own quota is spent, via the system token', async () => {
    // GitHub charges a per-user quota only after authenticating the token,
    // and its refusal names the account id — enough to finish the lookup
    // with the system token. Sign-in must not depend on the student's quota.
    vi.stubEnv('GITHUB_TOKEN', 'ghp_systemtoken_for_tests');
    cookieJar.set('github_oauth_token', freshToken('spent'));
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'API rate limit exceeded for user ID 583231. Please wait.' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json', 'x-ratelimit-remaining': '0' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(GITHUB_USER), { status: 200, headers: { 'Content-Type': 'application/json' } }),
      );
    const result = await getViewer();
    expect(result.status).toBe('authenticated');
    if (result.status === 'authenticated') expect(result.viewer.login).toBe('octocat');
    const [, secondCall] = fetchMock.mock.calls;
    expect(String(secondCall[0])).toBe('https://api.github.com/user/583231');
    expect((secondCall[1] as RequestInit).headers).toMatchObject({ Authorization: 'Bearer ghp_systemtoken_for_tests' });
    vi.unstubAllEnvs();
  });

  it('stays unavailable when the quota is spent and the by-id answer is for someone else', async () => {
    vi.stubEnv('GITHUB_TOKEN', 'ghp_systemtoken_for_tests');
    cookieJar.set('github_oauth_token', freshToken('spent-mismatch'));
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'API rate limit exceeded for user ID 1. Please wait.' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json', 'x-ratelimit-remaining': '0' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(GITHUB_USER), { status: 200, headers: { 'Content-Type': 'application/json' } }),
      );
    expect((await getViewer()).status).toBe('unavailable');
    vi.unstubAllEnvs();
  });

  it('stays unavailable when the quota is spent and there is no system token', async () => {
    vi.stubEnv('GITHUB_TOKEN', '');
    cookieJar.set('github_oauth_token', freshToken('spent-no-system'));
    respondWith(403, { message: 'API rate limit exceeded for user ID 583231.' });
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ message: 'API rate limit exceeded for user ID 583231.' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json', 'x-ratelimit-remaining': '0' },
      }),
    );
    expect((await getViewer()).status).toBe('unavailable');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.unstubAllEnvs();
  });

  it('maps 500 to unavailable', async () => {
    cookieJar.set('github_oauth_token', freshToken('servererror'));
    respondWith(500, {});
    expect((await getViewer()).status).toBe('unavailable');
  });

  it('maps a network failure to unavailable', async () => {
    cookieJar.set('github_oauth_token', freshToken('netfail'));
    fetchMock.mockRejectedValue(new Error('ECONNRESET'));
    expect((await getViewer()).status).toBe('unavailable');
  });

  it('treats an unrecognized body as unavailable rather than trusting it', async () => {
    cookieJar.set('github_oauth_token', freshToken('badbody'));
    respondWith(200, { login: 'octocat' }); // no numeric id
    expect((await getViewer()).status).toBe('unavailable');
  });
});

describe('getViewer — caching', () => {
  it('asks GitHub once, then serves from cache', async () => {
    const token = freshToken('cachehit');
    cookieJar.set('github_oauth_token', token);
    respondWith(200, GITHUB_USER);

    const first = await getViewer();
    const second = await getViewer();

    expect(first.status).toBe('authenticated');
    expect(second.status).toBe('authenticated');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('caches a 401 so a rotating attacker cannot hammer GitHub', async () => {
    const token = freshToken('cachemiss');
    cookieJar.set('github_oauth_token', token);
    respondWith(401, { message: 'Bad credentials' });

    expect((await getViewer()).status).toBe('invalid');
    expect((await getViewer()).status).toBe('invalid');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('stores no token material in the cache entry', async () => {
    const token = freshToken('nosecrets');
    cookieJar.set('github_oauth_token', token);
    respondWith(200, GITHUB_USER);
    await getViewer();

    const key = viewerCacheKey(token);
    expect(key).not.toContain(token);
    expect(key.startsWith('ghid:')).toBe(true);

    const raw = JSON.stringify(await kvGet(key));
    expect(raw).not.toContain(token);
    expect(raw).not.toMatch(/gho_|ghp_|github_pat_/);
    expect(raw).toContain('octocat');
  });

  it('does not cache an unavailable verdict', async () => {
    const token = freshToken('nocacheunavail');
    cookieJar.set('github_oauth_token', token);
    respondWith(500, {});
    await getViewer();
    // A GitHub outage must not pin the student into a bad state.
    respondWith(200, GITHUB_USER);
    expect((await getViewer()).status).toBe('authenticated');
  });

  it('invalidateViewerCache forces a re-check', async () => {
    const token = freshToken('logout');
    cookieJar.set('github_oauth_token', token);
    respondWith(200, GITHUB_USER);
    await getViewer();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await invalidateViewerCache(token);
    await getViewer();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps the freshness window short enough to bound revocation lag', () => {
    expect(VIEWER_CACHE_TTL_SECONDS).toBeLessThanOrEqual(15 * 60);
  });
});

describe('getViewer — staying signed in', () => {
  /** Signs a token in once, then lets the short trusted cache lapse, as after ten quiet minutes. */
  async function signedInThenCacheLapsed(label: string): Promise<string> {
    const token = freshToken(label);
    cookieJar.set('github_oauth_token', token);
    respondWith(200, GITHUB_USER);
    expect((await getViewer()).status).toBe('authenticated');
    await kvDel(viewerCacheKey(token));
    return token;
  }

  it('keeps a student signed in when GitHub times out on a later visit', async () => {
    await signedInThenCacheLapsed('staytimeout');
    fetchMock.mockRejectedValue(new Error('The operation was aborted due to timeout'));
    const r = await getViewer();
    expect(r.status).toBe('authenticated');
    if (r.status === 'authenticated') expect(r.viewer.login).toBe('octocat');
  });

  it('keeps a student signed in through a GitHub 5xx', async () => {
    await signedInThenCacheLapsed('stay500');
    respondWith(502, {});
    expect((await getViewer()).status).toBe('authenticated');
  });

  it('still signs out on a real 401, and forgets the fallback', async () => {
    await signedInThenCacheLapsed('stay401');
    respondWith(401, { message: 'Bad credentials' });
    expect((await getViewer()).status).toBe('invalid');
    // Even if GitHub then goes down, the revoked token does not come back.
    await new Promise((r) => setTimeout(r, 0));
    const token = cookieJar.get('github_oauth_token')!;
    await kvDel(viewerCacheKey(token));
    fetchMock.mockRejectedValue(new Error('ECONNRESET'));
    expect((await getViewer()).status).toBe('unavailable');
  });

  it('signing out removes the fallback too', async () => {
    const token = await signedInThenCacheLapsed('staylogout');
    await invalidateViewerCache(token);
    fetchMock.mockRejectedValue(new Error('ECONNRESET'));
    expect((await getViewer()).status).toBe('unavailable');
  });

  it('never falls back for a token GitHub has not confirmed before', async () => {
    cookieJar.set('github_oauth_token', freshToken('staynever'));
    fetchMock.mockRejectedValue(new Error('ECONNRESET'));
    expect((await getViewer()).status).toBe('unavailable');
  });

  it('keeps the fallback as long as the session cookie lives', () => {
    expect(LAST_KNOWN_TTL_SECONDS).toBe(30 * 24 * 60 * 60);
  });
});

describe('getViewerToken', () => {
  it('returns the raw cookie value, separately from the viewer object', async () => {
    const token = freshToken('rawtoken');
    cookieJar.set('github_oauth_token', token);
    expect(await getViewerToken()).toBe(token);
  });

  it('returns null when there is no session cookie', async () => {
    expect(await getViewerToken()).toBeNull();
  });

  it('is not reachable from the Viewer object', async () => {
    const token = freshToken('noleak');
    cookieJar.set('github_oauth_token', token);
    respondWith(200, GITHUB_USER);
    const result = await getViewer();
    if (result.status !== 'authenticated') throw new Error('expected authenticated');
    expect(JSON.stringify(result.viewer)).not.toContain(token);
    expect(Object.keys(result.viewer).sort()).toEqual(['avatarUrl', 'id', 'login', 'name']);
  });
});

describe('rateLimitedUserId', () => {
  it('reads the account id out of a primary-rate-limit refusal', () => {
    expect(rateLimitedUserId({ message: 'API rate limit exceeded for user ID 144413200. If you reach out…' })).toBe(144413200);
  });
  it('is null for secondary-limit and unrelated messages', () => {
    expect(rateLimitedUserId({ message: 'You have exceeded a secondary rate limit.' })).toBeNull();
    expect(rateLimitedUserId({ message: 'API rate limit exceeded for 203.0.113.9.' })).toBeNull();
    expect(rateLimitedUserId(null)).toBeNull();
    expect(rateLimitedUserId('API rate limit exceeded for user ID 5')).toBeNull();
  });
});

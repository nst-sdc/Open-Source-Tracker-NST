import { NextResponse } from 'next/server';
import { getViewer } from '@/lib/session';
import { isSameOrigin } from '@/lib/same-origin';
import { checkRateLimit, rateLimitedResponse } from '@/lib/rate-limit';
import { MAX_ACTIVE, activeClaimsOf, boardStats, toRow } from '@/lib/board';
import { getIssues, claimIssue, getClaims, releaseIssue, submitPr } from '@/lib/kv-board';
import { checkAdminAuth } from '@/lib/admin-auth';
import { formatOpensAt, isWorkshopOpen, workshopOpensAt } from '@/lib/workshop';

export const dynamic = 'force-dynamic';

/**
 * The workshop issue board. Signed-in students only: the list is a shared
 * work queue, and every write is tied to the GitHub session, never the body.
 *
 * GET  → every issue with who holds it, plus the caller's own slots.
 * POST → { action: 'claim' | 'release' | 'submit', id, prUrl? }
 *
 * Until the workshop opens (lib/workshop.ts) both answer 423 for everyone
 * but admins, with the opening time, so the page shows a countdown. Admins
 * see the board as it is being built; `preview` tells the page so.
 */
/** 423 Locked until the workshop opens; null for admins and once open. */
async function lockedResponse(): Promise<{ response: NextResponse | null; opensAt: string; locked: boolean }> {
  const opensAt = workshopOpensAt();
  const locked = !isWorkshopOpen(opensAt);
  if (!locked || (await checkAdminAuth())) return { response: null, opensAt, locked };
  const [{ ok, removed }, all] = await Promise.all([getClaims(), getIssues()]);
  const issues = ok ? all.filter((i) => !(i.id in removed)) : all;
  return {
    response: NextResponse.json(
      { locked: true, opensAt, waiting: { issues: issues.length, orgs: new Set(issues.map((i) => i.org)).size } },
      { status: 423, headers: { 'Cache-Control': 'no-store' } },
    ),
    opensAt,
    locked,
  };
}

function sessionError(status: 'anonymous' | 'invalid' | 'unavailable') {
  if (status === 'unavailable') return NextResponse.json({ error: 'We could not reach GitHub to check your sign-in. Try again in a moment.' }, { status: 503 });
  return NextResponse.json({ error: status === 'anonymous' ? 'Sign in with GitHub to see the board.' : 'Your GitHub sign-in expired. Sign in again.' }, { status: 401 });
}

export async function GET(request: Request) {
  const lock = await lockedResponse();
  if (lock.response) return lock.response;
  const session = await getViewer(request);
  if (session.status !== 'authenticated') return sessionError(session.status);
  const { viewer } = session;
  const { ok, claims, removed } = await getClaims();
  if (!ok) return NextResponse.json({ error: 'The board is not reachable right now.' }, { status: 503 });
  const byIssue = new Map(claims.map((c) => [c.issueId, c]));
  const issues = (await getIssues()).filter((i) => !(i.id in removed));
  const live = claims.filter((c) => !(c.issueId in removed));
  return NextResponse.json({
    viewer: { login: viewer.login, name: viewer.name, avatarUrl: viewer.avatarUrl },
    ...(lock.locked ? { preview: { opensAt: lock.opensAt } } : {}),
    limit: MAX_ACTIVE,
    active: activeClaimsOf(live, viewer.id).length,
    stats: boardStats(issues.length, live),
    issues: issues.map((i) => toRow(i, byIssue.get(i.id), viewer.id)),
  });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const lock = await lockedResponse();
  if (lock.response) return NextResponse.json({ error: `The board opens on ${formatOpensAt(lock.opensAt)}.` }, { status: 423 });
  const session = await getViewer(request);
  if (session.status !== 'authenticated') return sessionError(session.status);
  const { viewer } = session;
  const limit = await checkRateLimit(`rl:board:user:${viewer.id}`, 30, 60);
  if (!limit.allowed) return rateLimitedResponse(limit.retryAfter, 'Slow down a little and try again in a minute.');

  let body: { action?: unknown; id?: unknown; prUrl?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }
  const id = typeof body.id === 'string' ? body.id : '';
  const result = body.action === 'claim' ? await claimIssue(id, viewer)
    : body.action === 'release' ? await releaseIssue(id, viewer.id)
    : body.action === 'submit' ? await submitPr(id, viewer.id, body.prUrl)
    : ({ ok: false, status: 400, error: 'Unknown action.' } as const);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true, claim: result.claim });
}

import { NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/admin-auth';
import { boardStats } from '@/lib/board';
import { adminAct, getIssues, getClaims, issuesUploadedAt, type AdminAction } from '@/lib/kv-board';

export const dynamic = 'force-dynamic';

const ACTIONS = new Set<AdminAction>(['close', 'reopen', 'release', 'remove', 'restore']);

/**
 * GET  /api/admin/board            — every claim with its issue, the removed list, totals.
 *      /api/admin/board?format=csv — the claims as a spreadsheet.
 * POST /api/admin/board            — { action, id, reason? }
 *   close    the pull request is in: the issue is solved and the student's slot is free
 *   reopen   undo a close
 *   release  take an issue back from a student who has gone quiet
 *   remove   take an invalid issue off the board (restore undoes it)
 */
export async function GET(request: Request) {
  if (!(await checkAdminAuth())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const [{ ok, claims, removed }, all, uploadedAt] = await Promise.all([getClaims(), getIssues(), issuesUploadedAt()]);
  if (!ok) return NextResponse.json({ error: 'The store did not answer.' }, { status: 503 });
  const byId = new Map(all.map((i) => [i.id, i]));
  const getIssue = (id: string) => byId.get(id);
  const rows = claims
    .map((c) => {
      const i = getIssue(c.issueId);
      return i ? { ...c, title: i.title, repo: i.repo, orgName: i.orgName, difficulty: i.difficulty, labels: i.labels } : null;
    })
    .filter((r): r is NonNullable<typeof r> => r !== null)
    .sort((a, b) => (b.submittedAt ?? b.claimedAt).localeCompare(a.submittedAt ?? a.claimedAt));
  if (new URL(request.url).searchParams.get('format') === 'csv') {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [['login', 'status', 'issue', 'repo', 'difficulty', 'labels', 'title', 'pr', 'claimedAt', 'submittedAt', 'solvedAt'].join(',')];
    for (const r of rows) lines.push([r.login, r.status, r.issueId, r.repo, r.difficulty, r.labels.join(' '), r.title, r.prUrl, r.claimedAt, r.submittedAt, r.solvedAt].map(esc).join(','));
    return new NextResponse(lines.join('\n'), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="issue-board-claims.csv"' } });
  }
  const total = all.filter((i) => !(i.id in removed)).length;
  return NextResponse.json({
    uploadedAt,
    stats: boardStats(total, claims.filter((c) => !(c.issueId in removed))),
    claims: rows,
    removed: Object.entries(removed).map(([id, reason]) => ({ id, reason, title: getIssue(id)?.title ?? id, repo: getIssue(id)?.repo ?? '' })),
  });
}

export async function POST(request: Request) {
  if (!(await checkAdminAuth())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  let body: { action?: unknown; id?: unknown; reason?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }
  if (typeof body.id !== 'string' || !ACTIONS.has(body.action as AdminAction)) return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
  const result = await adminAct(body.action as AdminAction, body.id, typeof body.reason === 'string' ? body.reason : '');
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true, claim: result.claim });
}

import { NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/admin-auth';
import { parseIssues } from '@/lib/board';
import { getIssues, issuesUploadedAt, putIssues } from '@/lib/kv-board';

export const dynamic = 'force-dynamic';

/**
 * The board's issue list, which never lives in the repository.
 *
 * GET /api/admin/board/issues — the current list as JSON (a backup, or the
 *     input for the next build run).
 * PUT /api/admin/board/issues — replace the list with the JSON array in the
 *     body (the output of scripts/board_build.py). Claims and removals are
 *     keyed by issue id and survive an upload that keeps the ids.
 *
 *   curl -b cookies.txt -X PUT -H 'Content-Type: application/json' \
 *        --data-binary @data/board-issues.json https://os.nstsdc.org/api/admin/board/issues
 */
export async function GET() {
  if (!(await checkAdminAuth())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const [issues, uploadedAt] = await Promise.all([getIssues(), issuesUploadedAt()]);
  return NextResponse.json({ uploadedAt, count: issues.length, issues });
}

export async function PUT(request: Request) {
  if (!(await checkAdminAuth())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'The body is not valid JSON.' }, { status: 400 });
  }
  // Accept the bare array or { issues: [...] } (the GET shape, so a backup can be put straight back).
  const list = Array.isArray(raw) ? raw : (raw as { issues?: unknown })?.issues;
  const parsed = parseIssues(list);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  if (parsed.issues.length === 0) return NextResponse.json({ error: 'The list is empty. To clear the board, remove issues one by one instead.' }, { status: 400 });
  const before = (await getIssues()).length;
  if (!(await putIssues(parsed.issues))) return NextResponse.json({ error: 'The store did not accept the list. Nothing changed.' }, { status: 503 });
  return NextResponse.json({ ok: true, count: parsed.issues.length, before, orgs: new Set(parsed.issues.map((i) => i.org)).size });
}

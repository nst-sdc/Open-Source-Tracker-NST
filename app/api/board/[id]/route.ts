import { NextResponse } from 'next/server';
import { getViewer } from '@/lib/session';
import { evidenceUrl } from '@/lib/board';
import { getIssue } from '@/lib/kv-board';
import { checkAdminAuth } from '@/lib/admin-auth';
import { isWorkshopOpen, workshopOpensAt } from '@/lib/workshop';

export const dynamic = 'force-dynamic';

/** One issue in full: why it matters, how to fix it, and the lines it was found on. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const opensAt = workshopOpensAt();
  if (!isWorkshopOpen(opensAt) && !(await checkAdminAuth())) return NextResponse.json({ locked: true, opensAt }, { status: 423 });
  const session = await getViewer(request);
  if (session.status !== 'authenticated') return NextResponse.json({ error: 'Sign in with GitHub to see the board.' }, { status: session.status === 'unavailable' ? 503 : 401 });
  const { id } = await params;
  const issue = await getIssue(id);
  if (!issue) return NextResponse.json({ error: 'No such issue.' }, { status: 404 });
  return NextResponse.json({ issue: { ...issue, evidence: issue.evidence.map((e) => ({ ...e, url: evidenceUrl(issue, e) })) } });
}

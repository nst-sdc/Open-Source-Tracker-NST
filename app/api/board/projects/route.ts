import { NextResponse } from 'next/server';
import { getViewer } from '@/lib/session';
import { checkAdminAuth } from '@/lib/admin-auth';
import { getClaims, getIssues, getProjects } from '@/lib/kv-board';
import { isWorkshopOpen, workshopOpensAt } from '@/lib/workshop';

export const dynamic = 'force-dynamic';

/**
 * GSoC projects to continue, for signed-in students. Sealed exactly like the
 * board: 423 for everyone but admins until the workshop opens. Each project
 * carries how many of its pending items are still open on the board.
 */
export async function GET(request: Request) {
  const opensAt = workshopOpensAt();
  if (!isWorkshopOpen(opensAt) && !(await checkAdminAuth())) return NextResponse.json({ locked: true, opensAt }, { status: 423, headers: { 'Cache-Control': 'no-store' } });
  const session = await getViewer(request);
  if (session.status !== 'authenticated') return NextResponse.json({ error: 'Sign in with GitHub to see the projects.' }, { status: session.status === 'unavailable' ? 503 : 401 });
  const [projects, issues, { claims, removed }] = await Promise.all([getProjects(), getIssues(), getClaims()]);
  const taken = new Set(claims.map((c) => c.issueId));
  const open = new Map<string, number>();
  for (const i of issues) {
    if (i.project && !(i.id in removed) && !taken.has(i.id)) open.set(i.project, (open.get(i.project) ?? 0) + 1);
  }
  return NextResponse.json({ projects: projects.map((p) => ({ ...p, openIssues: open.get(p.id) ?? 0 })) });
}

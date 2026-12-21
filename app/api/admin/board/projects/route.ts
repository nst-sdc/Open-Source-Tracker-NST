import { NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/admin-auth';
import { parseProjects } from '@/lib/board';
import { getProjects, projectsUploadedAt, putProjects } from '@/lib/kv-board';

export const dynamic = 'force-dynamic';

/**
 * The board's project list (GSoC projects to continue). Like the issue list
 * it never lives in the repository.
 *
 * GET /api/admin/board/projects — the current list as JSON.
 * PUT /api/admin/board/projects — replace it with the JSON array in the body
 *     (the output of scripts/board_projects.py), or { projects: [...] }.
 */
export async function GET() {
  if (!(await checkAdminAuth())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const [projects, uploadedAt] = await Promise.all([getProjects(), projectsUploadedAt()]);
  return NextResponse.json({ uploadedAt, count: projects.length, projects });
}

export async function PUT(request: Request) {
  if (!(await checkAdminAuth())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'The body is not valid JSON.' }, { status: 400 });
  }
  const list = Array.isArray(raw) ? raw : (raw as { projects?: unknown })?.projects;
  const parsed = parseProjects(list);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  if (parsed.projects.length === 0) return NextResponse.json({ error: 'The list is empty.' }, { status: 400 });
  const before = (await getProjects()).length;
  if (!(await putProjects(parsed.projects))) return NextResponse.json({ error: 'The store did not accept the list. Nothing changed.' }, { status: 503 });
  return NextResponse.json({ ok: true, count: parsed.projects.length, before, orgs: new Set(parsed.projects.map((p) => p.org)).size });
}

import { NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/admin-auth';
import { getStudentsKV } from '@/lib/kv-students';
import { allProgress } from '@/lib/roadmap-progress';

export const dynamic = 'force-dynamic';

/** GET /api/admin/roadmap — every student's roadmap progress, with the roster so those not started show too. */
export async function GET() {
  if (!(await checkAdminAuth())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const roster = (await getStudentsKV().catch(() => [])).map((s) => ({ github: s.github, name: s.name, campus: s.campus, year: s.year }));
  const { ok, all } = await allProgress(roster.map((r) => r.github));
  if (!ok) return NextResponse.json({ error: 'The store did not answer. Try again shortly.' }, { status: 503 });
  return NextResponse.json({ people: all, roster });
}

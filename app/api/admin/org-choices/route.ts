import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { checkAdminAuth } from '@/lib/admin-auth';
import { getStudentsKV } from '@/lib/kv-students';
import { MAX_ORG_CHOICES, ORG_LOGIN_RE, allChoices, spreadOf, unchooseOrg } from '@/lib/org-choices';

export const dynamic = 'force-dynamic';

/** GET /api/admin/org-choices — everyone's chosen organisations, and how they are spread. */
export async function GET() {
  if (!(await checkAdminAuth())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  // The whole roster rides along: the page lists students who have chosen nothing yet, and
  // every roster login is looked up so a choice missing from the index still shows.
  const roster = (await getStudentsKV().catch(() => [])).map((s) => ({ github: s.github, name: s.name, campus: s.campus, year: s.year }));
  const { ok, all } = await allChoices(roster.map((r) => r.github));
  if (!ok) return NextResponse.json({ error: 'The store did not answer. Try again shortly.' }, { status: 503 });
  return NextResponse.json({ max: MAX_ORG_CHOICES, people: all, spread: spreadOf(all), roster });
}

/** DELETE /api/admin/org-choices?github=<person>&org=<login> — remove one choice from a person's list. */
export async function DELETE(request: Request) {
  if (!(await checkAdminAuth())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const q = new URL(request.url).searchParams;
  const github = q.get('github')?.trim() ?? '', org = q.get('org')?.trim() ?? '';
  if (!/^[A-Za-z0-9-]{1,39}$/.test(github) || !ORG_LOGIN_RE.test(org)) return NextResponse.json({ error: 'Missing or malformed ?github= or ?org=' }, { status: 400 });
  const result = await unchooseOrg(github, org);
  if (!result.ok) return NextResponse.json({ error: 'Could not save right now. Try again shortly.' }, { status: 503 });
  revalidatePath(`/contributors/${github}`);
  return NextResponse.json({ ok: true });
}

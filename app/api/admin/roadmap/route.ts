import { NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/admin-auth';
import { getStudentsKV } from '@/lib/kv-students';
import { allProgress } from '@/lib/roadmap-progress';
import { allChoices } from '@/lib/org-choices';
import { readProfileCachesStrict } from '@/lib/profile-cache';
import { evidenceFromCache } from '@/lib/roadmap-evidence';
import { dojoQuestsOf, readDojo } from '@/lib/dojo';
import type { Evidence } from '@/lib/roadmap-checks';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/roadmap — every student's roadmap progress, with the roster
 * so those not started show too, and what each started student's own GitHub
 * activity proves (the same evidence they see on /roadmap). Profiles are read
 * only for students who started the roadmap, chose organisations or merged a
 * dojo quest.
 */
export async function GET() {
  if (!(await checkAdminAuth())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const roster = (await getStudentsKV().catch(() => [])).map((s) => ({ github: s.github, name: s.name, campus: s.campus, year: s.year }));
  const logins = roster.map((r) => r.github);
  const [{ ok, all }, choices, dojo] = await Promise.all([allProgress(logins), allChoices(logins), readDojo().catch(() => null)]);
  if (!ok) return NextResponse.json({ error: 'The store did not answer. Try again shortly.' }, { status: 503 });

  const onRoster = new Set(logins.map((g) => g.toLowerCase()));
  const chosenBy = new Map((choices.ok ? choices.all : []).map((c) => [c.github.toLowerCase(), c.orgs.map((o) => ({ login: o.login, name: o.name }))]));
  const inDojo = Object.keys(dojo?.byLogin ?? {}).filter((g) => onRoster.has(g));
  const who = [...new Set([...all.map((p) => p.github.toLowerCase()), ...chosenBy.keys(), ...inDojo])];
  const evidence: Record<string, Evidence> = {};
  let partial = false;
  try {
    const caches = await readProfileCachesStrict(who);
    who.forEach((g, i) => {
      evidence[g] = evidenceFromCache(g, { signedIn: true, onRoster: onRoster.has(g) }, caches[i], chosenBy.get(g) ?? [], dojo ? dojoQuestsOf(dojo, g) : []);
    });
  } catch {
    // Without profiles, steps still show from what students ticked themselves.
    partial = true;
  }
  return NextResponse.json({ people: all, roster, evidence, partial });
}

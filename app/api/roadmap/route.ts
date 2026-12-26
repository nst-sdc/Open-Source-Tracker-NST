import { NextResponse } from 'next/server';
import { getViewer } from '@/lib/session';
import { isSameOrigin } from '@/lib/same-origin';
import { checkRateLimit, rateLimitedResponse } from '@/lib/rate-limit';
import { getStudentsKV, findStudent } from '@/lib/kv-students';
import { cleanDone, readProgress, saveChecks, saveOrgChecks, saveProgress } from '@/lib/roadmap-progress';
import { cleanChecks, cleanOrgChecks, EMPTY_EVIDENCE } from '@/lib/roadmap-checks';
import { evidenceFor } from '@/lib/roadmap-evidence';

export const dynamic = 'force-dynamic';

/** GET /api/roadmap — the signed-in person's own progress and evidence (nothing when signed out), and whether they may save. */
export async function GET(request: Request): Promise<Response> {
  const session = await getViewer(request);
  if (session.status !== 'authenticated') return NextResponse.json({ signedIn: false, onRoster: false, progress: null, evidence: EMPTY_EVIDENCE });
  const login = session.viewer.login;
  const onRoster = !!findStudent(await getStudentsKV(), login);
  const [{ ok, progress }, evidence] = await Promise.all([readProgress(login), evidenceFor(login, onRoster)]);
  if (!ok) return NextResponse.json({ error: 'Could not read your progress right now. Try again shortly.' }, { status: 503 });
  return NextResponse.json({ signedIn: true, onRoster, github: login, avatarUrl: session.viewer.avatarUrl, progress, evidence });
}

/**
 * PUT /api/roadmap — save your own ticks. One of:
 *   { program: "<roadmap id>", done: ["<step id>", ...] }   steps marked done
 *   { checks: ["<step>:<check>", ...] }                       personal checkpoints
 *   { org: "<login>", checks: ["<check>", ...] }              one organisation's checkpoints
 * The person is whoever GitHub says is calling, never the body; only
 * students on the tracker's roster can save, so admins see real students.
 */
export async function PUT(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return NextResponse.json({ error: 'Cross-origin request refused' }, { status: 403 });
  const session = await getViewer(request);
  if (session.status === 'unavailable') return NextResponse.json({ error: 'Could not verify your sign-in right now. Try again in a minute.' }, { status: 503 });
  if (session.status !== 'authenticated') return NextResponse.json({ error: 'Sign in with GitHub to save your progress.' }, { status: 401 });
  const limited = await checkRateLimit(`rl:roadmap:user:${session.viewer.id}`, 600, 3600);
  if (!limited.allowed) return rateLimitedResponse(limited.retryAfter);
  if (!findStudent(await getStudentsKV(), session.viewer.login)) {
    return NextResponse.json({ error: 'Only students on the tracker can save progress. Join the tracker first.', reason: 'not-on-roster' }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as { program?: unknown; done?: unknown; checks?: unknown; org?: unknown } | null;
  const v = session.viewer;
  const who = { github: v.login, name: v.name, avatarUrl: v.avatarUrl };

  let saved;
  if (body && body.org !== undefined) {
    const clean = cleanOrgChecks(body.org, body.checks);
    if (!clean) return NextResponse.json({ error: 'Unknown organisation or malformed checkpoints.' }, { status: 400 });
    saved = await saveOrgChecks(who, clean.org, clean.checks);
  } else if (body && body.checks !== undefined) {
    const clean = cleanChecks(body.checks);
    if (!clean) return NextResponse.json({ error: 'Malformed checkpoints.' }, { status: 400 });
    saved = await saveChecks(who, clean);
  } else {
    const clean = cleanDone(body?.program, body?.done);
    if (!clean) return NextResponse.json({ error: 'Unknown roadmap or malformed steps.' }, { status: 400 });
    saved = await saveProgress(who, clean.program.id, clean.done);
  }
  if (!saved.ok) return NextResponse.json({ error: 'Could not save right now. Try again shortly.' }, { status: 503 });
  return NextResponse.json({ ok: true, progress: saved.progress });
}

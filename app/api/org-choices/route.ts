import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getViewer, type Viewer } from '@/lib/session';
import { isSameOrigin } from '@/lib/same-origin';
import { checkRateLimit, rateLimitedResponse } from '@/lib/rate-limit';
import { explorerCard } from '@/lib/org-choices-known';
import { getStudentsKV, findStudent } from '@/lib/kv-students';
import { MAX_ORG_CHOICES, ORG_LOGIN_RE, REFUSAL_TEXT, chooseOrg, readChoices, unchooseOrg } from '@/lib/org-choices';

export const dynamic = 'force-dynamic';

const NOT_ON_ROSTER = 'Only students on the tracker can choose organisations. Join the tracker first.';

/** GET /api/org-choices — the signed-in person's own list (empty when signed out), and whether they may choose. */
export async function GET(request: Request): Promise<Response> {
  const session = await getViewer(request);
  if (session.status !== 'authenticated') return NextResponse.json({ signedIn: false, onRoster: false, orgs: [], max: MAX_ORG_CHOICES });
  const onRoster = !!findStudent(await getStudentsKV(), session.viewer.login);
  const { ok, choices } = await readChoices(session.viewer.login);
  if (!ok) return NextResponse.json({ error: 'Could not read your list right now. Try again shortly.' }, { status: 503 });
  return NextResponse.json({ signedIn: true, onRoster, github: session.viewer.login, orgs: choices?.orgs ?? [], max: MAX_ORG_CHOICES });
}

/**
 * Who may write: a signed-in GitHub account that is on the tracker's roster,
 * for its own list only. The person never comes from the body; it is whoever
 * GitHub says is calling.
 */
async function owner(request: Request): Promise<{ error: Response } | { viewer: Viewer }> {
  if (!isSameOrigin(request)) return { error: NextResponse.json({ error: 'Cross-origin request refused' }, { status: 403 }) };
  const session = await getViewer(request);
  if (session.status === 'unavailable') return { error: NextResponse.json({ error: 'Could not verify your sign-in right now. Try again in a minute.' }, { status: 503 }) };
  if (session.status !== 'authenticated') return { error: NextResponse.json({ error: 'Sign in with GitHub to choose organisations.' }, { status: 401 }) };
  const limited = await checkRateLimit(`rl:org-choices:user:${session.viewer.id}`, 60, 3600);
  if (!limited.allowed) return { error: rateLimitedResponse(limited.retryAfter) };
  // Choosing is for students on the tracker; anyone may still browse.
  if (!findStudent(await getStudentsKV(), session.viewer.login)) return { error: NextResponse.json({ error: NOT_ON_ROSTER, reason: 'not-on-roster' }, { status: 403 }) };
  return { viewer: session.viewer };
}

function answer(result: Awaited<ReturnType<typeof chooseOrg>>, github: string) {
  if (!result.ok) {
    if (result.reason === 'unavailable') return NextResponse.json({ error: 'Could not save right now. Try again shortly.' }, { status: 503 });
    return NextResponse.json({ error: REFUSAL_TEXT[result.reason], reason: result.reason }, { status: result.reason === 'invalid' ? 400 : 409 });
  }
  revalidatePath(`/contributors/${github}`);
  return NextResponse.json({ ok: true, orgs: result.choices.orgs, max: MAX_ORG_CHOICES });
}

/** POST /api/org-choices — add one organisation. Body: { org: "<login>" } */
export async function POST(request: Request): Promise<Response> {
  const who = await owner(request);
  if ('error' in who) return who.error;
  const body = (await request.json().catch(() => null)) as { org?: unknown } | null;
  const org = typeof body?.org === 'string' ? body.org.trim() : '';
  // Only an organisation the organisations page shows; its login and name are taken from the card, never from the caller.
  const card = ORG_LOGIN_RE.test(org) ? await explorerCard(org) : null;
  if (!card) return NextResponse.json({ error: REFUSAL_TEXT.invalid, reason: 'invalid' }, { status: 400 });
  return answer(await chooseOrg({ github: who.viewer.login, name: who.viewer.name, avatarUrl: who.viewer.avatarUrl }, card), who.viewer.login);
}

/** DELETE /api/org-choices?org=<login> — remove one organisation from your own list. */
export async function DELETE(request: Request): Promise<Response> {
  const who = await owner(request);
  if ('error' in who) return who.error;
  const org = new URL(request.url).searchParams.get('org')?.trim() ?? '';
  if (!ORG_LOGIN_RE.test(org)) return NextResponse.json({ error: REFUSAL_TEXT.invalid, reason: 'invalid' }, { status: 400 });
  return answer(await unchooseOrg(who.viewer.login, org), who.viewer.login);
}

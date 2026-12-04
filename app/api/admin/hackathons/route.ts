import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { checkAdminAuth } from '@/lib/admin-auth';
import { getStudentsKV } from '@/lib/kv-students';
import { buildSubmissions, hasAllProjectsPage, manualSubmission, mappedMember, parseHackathonIndex, parseListingTitle, parseProfilePage, parseProjectsPage, parseWinners, PROFILE_VERSION, WMD, type Hackathon } from '@/lib/hackathons';
import { fetchAllProjectsPage, fetchHackathonIndex, fetchProfilePage, fetchProjectsPage } from '@/lib/hackathon-fetch';
import { addManualSubmission, getHackathons, getListedProjects, getOverrides, getProfiles, putProfiles, removeHackathon, removeManualSubmission, saveHackathons, saveListedProjects, setAward, setHidden, setMemberMapping, upsertHackathon } from '@/lib/kv-hackathons';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/** Profile pages fetched per scan step; three at a time with retries, so the site is not hammered. */
const PROFILES_PER_STEP = 30;
/** A hacker's profile is read again after this long, in case they updated their college. */
const PROFILE_TTL_MS = 60 * 24 * 60 * 60 * 1000;

/** GET /api/admin/hackathons — every hackathon with its submissions, plus the overrides. */
export async function GET() {
  if (!(await checkAdminAuth())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const [hackathons, overrides] = await Promise.all([getHackathons(), getOverrides()]);
  return NextResponse.json({ hackathons, overrides });
}

/**
 * POST /api/admin/hackathons
 *   { action: 'discover' }                      — read the WeMakeDevs index; add hackathons not listed yet
 *   { action: 'scan', slug, cursor }            — one step: cursor 0 reads the projects page, later steps
 *                                                 read up to PROFILES_PER_STEP member profiles; the last
 *                                                 step builds the submissions. Returns { cursor, total, done }.
 *   { action: 'award', key, award }             — set or clear an award on a submission
 *   { action: 'hide', key, hidden }             — hide or show a submission on the public page
 *   { action: 'remove', slug }                  — drop a hackathon from the list
 *   { action: 'add', slug, title, blurb, team, githubs, links, award }
 *                                               — a submission typed in by hand (members as GitHub logins,
 *                                                 resolved on the roster); for hackathons with no listing
 *   { action: 'delete', key }                   — remove a hand-added submission
 *   { action: 'map', key, slug, github }        — tie a member of a submission to a roster login ('' clears)
 */
export async function POST(request: Request) {
  if (!(await checkAdminAuth())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { action?: string; slug?: string; cursor?: number; key?: string; award?: string; hidden?: boolean; title?: string; blurb?: string; team?: string; githubs?: string[]; links?: Array<{ label: string; url: string }>; github?: string };

  if (body.action === 'discover') {
    const html = await fetchHackathonIndex();
    if (typeof html !== 'string') return NextResponse.json({ error: 'Could not read the WeMakeDevs hackathons page.' }, { status: 502 });
    const found = parseHackathonIndex(html);
    const list = await getHackathons();
    const known = new Map(list.map((h) => [h.slug, h]));
    const added = found.filter((f) => !known.has(f.slug));
    // Names and dates follow the index; a hackathon first created by a scan carries its slug as the name until here.
    for (const f of found) {
      const h = known.get(f.slug);
      if (h) Object.assign(h, { name: f.name, ...(f.when ? { when: f.when } : {}) });
    }
    for (const f of added) list.push({ ...f, url: `${WMD}/hackathons/${f.slug}`, submissions: [] });
    await saveHackathons(list);
    revalidatePath('/hackathons');
    return NextResponse.json({ found: found.length, added: added.map((a) => a.slug), hackathons: list });
  }

  if (body.action === 'scan') {
    const slug = (body.slug ?? '').trim();
    if (!/^[a-z0-9-]+$/.test(slug)) return NextResponse.json({ error: 'Bad slug' }, { status: 400 });
    const cursor = Math.max(0, Number(body.cursor ?? 0) || 0);
    const list = await getHackathons();
    const h: Hackathon = list.find((x) => x.slug === slug) ?? { slug, name: slug, url: `${WMD}/hackathons/${slug}`, submissions: [] };

    if (cursor === 0) {
      const html = await fetchProjectsPage(slug);
      if (typeof html !== 'string') return NextResponse.json({ error: `Could not read ${h.url}/projects (${html === 404 ? 'not found' : 'no response'}).` }, { status: 502 });
      // A winners view links to /projects/all for the full list; the winners
      // themselves become awards unless an admin sets one.
      const winners = parseWinners(html);
      let listing = html;
      if (hasAllProjectsPage(html)) {
        const all = await fetchAllProjectsPage(slug);
        if (typeof all === 'string') listing = all;
      }
      const projects = parseProjectsPage(listing);
      await saveListedProjects(slug, projects);
      // A hackathon the index does not list (the Wispr challenge) is named from its own page.
      const name = h.name === slug ? (parseListingTitle(html) ?? h.name) : h.name;
      await upsertHackathon({ ...h, name, winners });
      const slugs = [...new Set(projects.flatMap((p) => p.members.map((m) => m.slug)))];
      return NextResponse.json({ cursor: 1, total: slugs.length, fetched: 0, done: false, note: `${projects.length} projects, ${slugs.length} hackers to read${winners.length ? `, ${winners.length} winners named` : ''}` });
    }

    const projects = (await getListedProjects(slug)) ?? [];
    const slugs = [...new Set(projects.flatMap((p) => p.members.map((m) => m.slug)))];
    const have = await getProfiles(slugs);
    const stale = Date.now() - PROFILE_TTL_MS;
    const todo = slugs.filter((s) => {
      const p = have.get(s);
      return !p || (p.v ?? 1) < PROFILE_VERSION || Date.parse(p.fetchedAt) < stale;
    });
    const batch = todo.slice(0, PROFILES_PER_STEP);
    const nameOf = new Map(projects.flatMap((p) => p.members.map((m) => [m.slug, m.name] as const)));
    const fetched = [];
    for (let i = 0; i < batch.length; i += 3) {
      const part = await Promise.all(
        batch.slice(i, i + 3).map(async (s) => {
          const html = await fetchProfilePage(s);
          if (html === 404) return parseProfilePage('', s, nameOf.get(s) ?? s);
          if (typeof html !== 'string') return null;
          return parseProfilePage(html, s, nameOf.get(s) ?? s);
        }),
      );
      for (const p of part) if (p) fetched.push(p.role || p.github.length ? p : { ...p, role: html404Note(p.role) });
    }
    await putProfiles(fetched);
    const remaining = todo.length - fetched.length;
    if (remaining > 0 && fetched.length > 0) {
      return NextResponse.json({ cursor: cursor + 1, total: slugs.length, fetched: slugs.length - remaining, done: false, note: `${remaining} hackers left` });
    }

    // Everything readable is read: build the submissions and publish.
    const [profiles, roster, current] = await Promise.all([getProfiles(slugs), getStudentsKV(), getHackathons()]);
    const submissions = buildSubmissions(slug, projects, profiles, roster);
    const stored = current.find((x) => x.slug === slug) ?? h;
    const next: Hackathon = { ...stored, scannedAt: new Date().toISOString(), projectsTotal: projects.length, profilesTotal: profiles.size, submissions };
    await upsertHackathon(next);
    revalidatePath('/hackathons');
    return NextResponse.json({ cursor: cursor + 1, total: slugs.length, fetched: profiles.size, done: true, note: `${submissions.length} NST submissions${remaining > 0 ? ` (${remaining} profiles unreadable)` : ''}`, hackathon: next });
  }

  if (body.action === 'award' && body.key) {
    const o = await setAward(body.key, String(body.award ?? ''));
    revalidatePath('/hackathons');
    return NextResponse.json({ ok: true, overrides: o });
  }
  if (body.action === 'hide' && body.key) {
    const o = await setHidden(body.key, Boolean(body.hidden));
    revalidatePath('/hackathons');
    return NextResponse.json({ ok: true, overrides: o });
  }
  if (body.action === 'add' && body.slug && body.title?.trim()) {
    const slug = body.slug.trim();
    const [list, roster, o] = await Promise.all([getHackathons(), getStudentsKV(), getOverrides()]);
    const h = list.find((x) => x.slug === slug);
    if (!h) return NextResponse.json({ error: 'Unknown hackathon; run Discover first.' }, { status: 404 });
    const keys = new Set([...h.submissions, ...(o.manual?.[slug] ?? [])].map((s) => s.key));
    const sub = manualSubmission(slug, { title: body.title, blurb: body.blurb, team: body.team, githubs: Array.isArray(body.githubs) ? body.githubs.map(String) : [], links: Array.isArray(body.links) ? body.links : [] }, roster, keys);
    if (sub.members.length === 0) return NextResponse.json({ error: 'At least one GitHub login is needed.' }, { status: 400 });
    let overrides = await addManualSubmission(sub);
    if (body.award?.trim()) overrides = await setAward(sub.key, body.award);
    revalidatePath('/hackathons');
    return NextResponse.json({ ok: true, submission: sub, overrides });
  }
  if (body.action === 'map' && body.key && body.slug) {
    const github = String(body.github ?? '').trim().replace(/^@/, '');
    if (!github) {
      const o = await setMemberMapping(body.key, body.slug, null);
      revalidatePath('/hackathons');
      return NextResponse.json({ ok: true, overrides: o });
    }
    const [list, roster, o] = await Promise.all([getHackathons(), getStudentsKV(), getOverrides()]);
    const student = roster.find((s) => s.github.toLowerCase() === github.toLowerCase());
    if (!student) return NextResponse.json({ error: `@${github} is not on the roster. Add them under Students first.` }, { status: 404 });
    const sub = [...list.flatMap((h) => h.submissions), ...Object.values(o.manual ?? {}).flat()].find((s) => s.key === body.key);
    const member = sub?.members.find((m) => m.slug === body.slug);
    if (!member) return NextResponse.json({ error: 'No such member on that submission.' }, { status: 404 });
    const next = await setMemberMapping(body.key, body.slug, mappedMember(member, student));
    revalidatePath('/hackathons');
    return NextResponse.json({ ok: true, overrides: next });
  }
  if (body.action === 'delete' && body.key) {
    const o = await removeManualSubmission(body.key);
    revalidatePath('/hackathons');
    return NextResponse.json({ ok: true, overrides: o });
  }
  if (body.action === 'remove' && body.slug) {
    await removeHackathon(body.slug);
    revalidatePath('/hackathons');
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}

const html404Note = (role: string) => role || '';

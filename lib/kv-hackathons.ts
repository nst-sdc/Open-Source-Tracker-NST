/**
 * lib/kv-hackathons.ts — storage for the hackathons page.
 *
 *   hackathons            the list shown publicly, each with its submissions
 *   wmd_projects:<slug>   a hackathon's parsed project cards, kept between scan steps
 *   wmd_profiles          hash: profile slug -> HackerProfile; shared across
 *                         hackathons, so a hacker is read once
 *   hackathon_overrides   admin edits: hidden submissions, awards
 */
import { kvGet, kvSet, kvDel } from './kv';
import { hashEntries, runCommands } from './kv-commands';
import { EMPTY_OVERRIDES, memberKey, type Hackathon, type HackathonOverrides, type HackerProfile, type ListedProject, type Submission, type SubmissionMember } from './hackathons';

export const HACKATHONS_KEY = 'hackathons';
export const PROFILES_KEY = 'wmd_profiles';
export const OVERRIDES_KEY = 'hackathon_overrides';
const projectsKey = (slug: string) => `wmd_projects:${slug}`;

export async function getHackathons(): Promise<Hackathon[]> {
  const list = await kvGet<Hackathon[]>(HACKATHONS_KEY);
  return Array.isArray(list) ? list : [];
}

export async function saveHackathons(list: Hackathon[]): Promise<boolean> {
  return kvSet(HACKATHONS_KEY, list);
}

export async function upsertHackathon(h: Hackathon): Promise<boolean> {
  const list = await getHackathons();
  const i = list.findIndex((x) => x.slug === h.slug);
  if (i === -1) list.push(h);
  else list[i] = h;
  return saveHackathons(list);
}

export async function removeHackathon(slug: string): Promise<boolean> {
  const list = await getHackathons();
  const kept = list.filter((x) => x.slug !== slug);
  await kvDel(projectsKey(slug));
  return saveHackathons(kept);
}

export const getListedProjects = (slug: string) => kvGet<ListedProject[]>(projectsKey(slug));
export const saveListedProjects = (slug: string, p: ListedProject[]) => kvSet(projectsKey(slug), p);

export async function getProfiles(slugs?: string[]): Promise<Map<string, HackerProfile>> {
  const out = new Map<string, HackerProfile>();
  if (slugs && slugs.length === 0) return out;
  const { ok, results } = await runCommands([slugs ? ['HMGET', PROFILES_KEY, ...slugs] : ['HGETALL', PROFILES_KEY]]);
  if (!ok) return out;
  const r = results[0];
  if (slugs) {
    (Array.isArray(r) ? r : []).forEach((v, i) => {
      if (typeof v === 'string') try { out.set(slugs[i], JSON.parse(v) as HackerProfile); } catch { /* skip */ }
    });
  } else {
    for (const [k, v] of Object.entries(hashEntries(r))) {
      try { out.set(k, JSON.parse(v) as HackerProfile); } catch { /* skip */ }
    }
  }
  return out;
}

export async function putProfiles(profiles: HackerProfile[]): Promise<boolean> {
  if (profiles.length === 0) return true;
  const { ok } = await runCommands([['HSET', PROFILES_KEY, ...profiles.flatMap((p) => [p.slug, JSON.stringify(p)])]]);
  return ok;
}

export async function getOverrides(): Promise<HackathonOverrides> {
  const o = await kvGet<HackathonOverrides>(OVERRIDES_KEY);
  return o && typeof o === 'object'
    ? { hidden: Array.isArray(o.hidden) ? o.hidden : [], awards: o.awards && typeof o.awards === 'object' ? o.awards : {}, manual: o.manual && typeof o.manual === 'object' ? o.manual : {}, members: o.members && typeof o.members === 'object' ? o.members : {} }
    : { ...EMPTY_OVERRIDES, hidden: [], awards: {}, manual: {}, members: {} };
}

export async function setMemberMapping(submissionKey: string, slug: string, member: SubmissionMember | null): Promise<HackathonOverrides> {
  const o = await getOverrides();
  o.members = o.members ?? {};
  if (member) o.members[memberKey(submissionKey, slug)] = member;
  else delete o.members[memberKey(submissionKey, slug)];
  await kvSet(OVERRIDES_KEY, o);
  return o;
}

export async function addManualSubmission(sub: Submission): Promise<HackathonOverrides> {
  const o = await getOverrides();
  o.manual = o.manual ?? {};
  o.manual[sub.hackathon] = [...(o.manual[sub.hackathon] ?? []).filter((s) => s.key !== sub.key), sub];
  await kvSet(OVERRIDES_KEY, o);
  return o;
}

export async function removeManualSubmission(key: string): Promise<HackathonOverrides> {
  const o = await getOverrides();
  for (const slug of Object.keys(o.manual ?? {})) o.manual![slug] = o.manual![slug].filter((s) => s.key !== key);
  delete o.awards[key];
  o.hidden = o.hidden.filter((k) => k !== key);
  await kvSet(OVERRIDES_KEY, o);
  return o;
}

export async function setHidden(key: string, hidden: boolean): Promise<HackathonOverrides> {
  const o = await getOverrides();
  o.hidden = hidden ? [...new Set([...o.hidden, key])] : o.hidden.filter((k) => k !== key);
  await kvSet(OVERRIDES_KEY, o);
  return o;
}

export async function setAward(key: string, award: string): Promise<HackathonOverrides> {
  const o = await getOverrides();
  if (award.trim()) o.awards[key] = award.trim();
  else delete o.awards[key];
  await kvSet(OVERRIDES_KEY, o);
  return o;
}

/**
 * lib/hackathons.ts
 *
 * NST submissions to WeMakeDevs hackathons, found from the public project
 * listings (wemakedevs.org/hackathons/<slug>/projects). A listing card
 * names the project, the team and its members, and links the repository
 * and demo; each member's profile page states where they study or work.
 * A submission is ours when a member's GitHub (from their profile or the
 * repository owner) is on the roster, or their stated college is one of
 * the four campuses. Pure: the fetches live in lib/hackathon-fetch.ts and
 * the store in lib/kv-hackathons.ts.
 */
import type { Student } from './kv-students';

export const WMD = 'https://www.wemakedevs.org';

export type Campus = NonNullable<Student['campus']>;
/** A stated college that is NST without saying which campus. */
export type CampusOrNst = Campus | 'NST';

export interface HackathonRef {
  slug: string;
  name: string;
  /** Dates as the index shows them, e.g. "Nov 26–29". */
  when?: string;
}

export interface ListedProject {
  title: string;
  blurb: string;
  team: string;
  members: Array<{ slug: string; name: string }>;
  /** Buttons on the card: Code, Demo, Live, … */
  links: Array<{ label: string; url: string }>;
  /** The track a solo challenge filed it under ("Builders", "No-Code"), when the card says. */
  track?: string;
}

/** A judges' pick named on a projects page, by title. */
export interface Winner {
  title: string;
  track: string;
}

/** Bump when parseProfilePage learns something new; older cached profiles are read again. */
export const PROFILE_VERSION = 3;

export interface HackerProfile {
  slug: string;
  /** From the profile page's heading; the listing's spelling until the page is read. */
  name: string;
  /** "Student at Rishihood University", "SWE at …"; '' when unknown; '(profile not found)' for a 404. */
  role: string;
  github: string[];
  linkedin: string[];
  fetchedAt: string;
  v?: number;
}

export interface SubmissionMember {
  name: string;
  slug: string;
  role: string;
  /** From the roster when their GitHub is on it, otherwise from the stated college; 'NST' when the college is Newton School of Technology with no campus named. */
  campus: CampusOrNst | null;
  year?: string;
  github?: string;
  onRoster: boolean;
  linkedin?: string;
}

export interface Submission {
  /** `<hackathon>/<project slug>`: stable across scans, used for awards and hiding. */
  key: string;
  hackathon: string;
  title: string;
  blurb: string;
  team: string;
  members: SubmissionMember[];
  links: Array<{ label: string; url: string }>;
  track?: string;
  /** Why it counts: one line, for the admin table. */
  why: string;
}

export interface Hackathon extends HackathonRef {
  url: string;
  scannedAt?: string;
  projectsTotal?: number;
  profilesTotal?: number;
  submissions: Submission[];
  /** Judges' picks from the listing, applied as awards unless an admin set one. */
  winners?: Winner[];
}

export interface HackathonOverrides {
  /** Submission keys an admin hid (same-name students from elsewhere, etc.). */
  hidden: string[];
  /** Submission key → award text ("1st place", "Winner, Track 02"). */
  awards: Record<string, string>;
  /** Submissions an admin added by hand, for hackathons with no project
   *  listing (Mergetober is a month of PRs, not a gallery). Keyed by hackathon slug. */
  manual?: Record<string, Submission[]>;
  /** Members an admin mapped to a roster login by hand (a profile with no
   *  GitHub link and a name the roster spells differently). Keyed by
   *  `<submission key>|<member slug>`, holding the resolved member. */
  members?: Record<string, SubmissionMember>;
}

export const memberKey = (submissionKey: string, slug: string) => `${submissionKey}|${slug}`;

/** A member resolved to a roster student, for the admin mapping. Pure. */
export function mappedMember(member: SubmissionMember, student: Pick<Student, 'github' | 'name' | 'campus' | 'year'>): SubmissionMember {
  return { ...member, name: student.name || member.name, github: student.github, campus: student.campus ?? member.campus, year: student.year, onRoster: true };
}

const decode = (s: string) =>
  s.replace(/&#x27;/g, "'").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
/** Tag-stripped, entity-decoded, markdown emphasis markers dropped (blurbs are pasted markdown). */
const text = (s: string) => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\*{1,2}([^*]*)\*{1,2}/g, '$1').replace(/\s+/g, ' ').trim();
/** A pasted-markdown blurb: leading headings, list numbers and the form's own question are dropped. Pure. */
export const blurbText = (s: string) =>
  text(s).replace(/^(?:#+\s*)?(?:\d+[.)]\s*)?(?:what did you build,? and what problem does it solve\??\s*)?/i, '').trim();
/** A person's name as typed on WeMakeDevs, without a stray trailing dot or comma. Pure. */
export const personName = (s: string) => text(s).replace(/[\s.,;:·-]+$/, '').trim();

export const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'project';

/** The hackathons the index page lists, in page order, without duplicates. Pure. */
export function parseHackathonIndex(html: string): HackathonRef[] {
  const out: HackathonRef[] = [];
  const seen = new Set<string>();
  // A card is one <a> around an image, a dates row and an <h3>; the image
  // markup alone runs past 2,000 characters, so the window is generous.
  for (const m of html.matchAll(/href="\/hackathons\/([a-z0-9-]+)"[^>]*>([\s\S]{0,12000}?)<\/a>/g)) {
    const slug = m[1];
    if (seen.has(slug)) continue;
    seen.add(slug);
    const h = m[2].match(/<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/);
    const alt = m[2].match(/\salt="([^"]+)"/);
    const name = (h ? text(h[1]) : alt ? decode(alt[1]) : '').slice(0, 80) || slug;
    const spans = [...m[2].matchAll(/<span class="translate-y-\[1px\]">([^<]+)<\/span>/g)].map((x) => decode(x[1]).trim());
    const when = spans.find((t) => /\d/.test(t));
    out.push({ slug, name, ...(when ? { when } : {}) });
  }
  return out;
}

/**
 * Every project card on a hackathon's projects page. Two card shapes exist:
 * team hackathons name the team and link each member by name; solo
 * challenges (the Wispr one) print the author's name, the track and an
 * "@handle" profile link. Pure.
 */
export function parseProjectsPage(html: string): ListedProject[] {
  const cards = html.split(/<h3(?: class="[^"]*")?>/).slice(1);
  const out: ListedProject[] = [];
  const embedded = parseEmbeddedProjects(html);
  for (const c of cards) {
    const title = text(c.split('</h3>')[0]);
    if (!title || title === 'Company' || title === 'Developers' || title === 'Businesses') continue; // footer and the submitter directory
    // Team cards mark the blurb with line-clamp; solo cards do not, so the longest paragraph stands in.
    const blurbM = c.match(/<p class="[^"]*line-clamp[^"]*">([\s\S]*?)<\/p>/);
    const longest = [...c.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((m) => blurbText(m[1])).filter((t) => t.length >= 60 && !t.startsWith('@')).sort((a, b) => b.length - a.length)[0];
    const teamM = c.match(/<span class="font-medium text-foreground">([^<]*)<\/span>/);
    let members = [...c.matchAll(/<a class="transition-colors[^"]*" href="\/([^"]+)">([^<]+)<\/a>/g)].map((m) => ({ slug: m[1], name: personName(m[2]) }));
    let track: string | undefined;
    if (members.length === 0) {
      // Solo card: <p>Name<span> · Track</span></p> … <a href="/handle">@handle</a>
      const author = c.match(/<p[^>]*>([^<]+)<span[^>]*>\s*·\s*(?:<!-- -->)?([^<]*)<\/span><\/p>/);
      const handles = [...c.matchAll(/<a [^>]*href="\/([a-z0-9._-]+)"[^>]*>@(?:<!-- -->)?[^<]*<\/a>/gi)].map((m) => m[1]);
      members = handles.map((h, i) => ({ slug: h, name: i === 0 && author ? personName(author[1]) : h }));
      if (author?.[2]?.trim()) track = decode(author[2]).trim();
    }
    // aria-label is "<title>: <button>"; the title may itself contain ": ", so the label is the last segment.
    const links = [...c.matchAll(/<a href="([^"]+)"[^>]*aria-label="([^"]+)"/g)].map((m) => ({ url: decode(m[1]), label: decode(m[2]).split(': ').pop()?.trim() ?? '' })).filter((l) => l.label);
    out.push({ title, blurb: blurbM ? blurbText(blurbM[1]) : longest ?? '', team: teamM ? decode(teamM[1]).trim() : '', members, links, ...(track ? { track } : {}) });
  }
  // The embedded list is the whole listing; cards only add their blurbs.
  if (embedded.length > out.length) {
    const blurbs = new Map(out.map((c) => [c.title.toLowerCase(), c.blurb]));
    return embedded.map((e) => ({ ...e, blurb: blurbs.get(e.title.toLowerCase()) ?? '' }));
  }
  return out;
}

/**
 * Some listings embed every submission as JSON in the page's data stream
 * (the Wispr challenge: 352 entries, of which the HTML renders two dozen
 * cards). Each entry carries title, author, member handles, tracks and the
 * demo / code / live links. Pure.
 */
export function parseEmbeddedProjects(html: string): ListedProject[] {
  const out: ListedProject[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/\{\\"id\\":\\"[0-9a-f-]{36}\\",\\"title\\":[\s\S]*?\\"blogs\\":\[[\s\S]*?\]\}/g)) {
    let e: { id?: string; title?: string; team?: string; members?: string[]; tracks?: string[]; video?: { youtubeId?: string; url?: string } | null; demo?: string | null; code?: string | null; live?: string | null };
    try {
      e = JSON.parse(m[0].replace(/\\"/g, '"').replace(/\\\\/g, '\\'));
    } catch {
      continue;
    }
    if (!e.title || !e.id || seen.has(e.id)) continue;
    seen.add(e.id);
    // `team` is the author on a solo challenge and the team name otherwise;
    // member names come from their profile pages, so here each is its handle.
    const members = (e.members ?? []).filter((s) => typeof s === 'string' && s).map((slug) => ({ slug, name: slug }));
    const demo = e.demo ?? (e.video?.youtubeId ? `https://youtu.be/${e.video.youtubeId}` : e.video?.url ?? null);
    const links = [demo ? { label: 'Demo', url: demo } : null, e.live ? { label: 'Live', url: e.live } : null, e.code ? { label: 'Code', url: e.code } : null].filter((l): l is { label: string; url: string } => Boolean(l));
    out.push({ title: decode(e.title).trim(), blurb: '', team: (e.team ?? '').trim(), members, links, ...(e.tracks?.[0] ? { track: e.tracks[0] } : {}) });
  }
  return out;
}

/** The hackathon's name from a listing page's <title>: "Winners | No Hands: The Wispr Challenge | WeMakeDevs x Wispr Flow" → "No Hands: The Wispr Challenge". Pure. */
export function parseListingTitle(html: string): string | null {
  const m = html.match(/<title>([^<]*)<\/title>/);
  if (!m) return null;
  const generic = /^(winners|all projects|projects|wemakedevs.*)$/i;
  const name = decode(m[1]).split(/\s*[|–-]\s+/).map((s) => s.trim()).find((s) => s && !generic.test(s));
  return name ? name.slice(0, 80) : null;
}

/** True when the projects page is a winners view with an "All Projects" tab elsewhere. Pure. */
export function hasAllProjectsPage(html: string): boolean {
  return /href="(?:\/hackathons)?\/[a-z0-9-]+\/projects\/all"/.test(html);
}

/** The judges' picks a projects page names, with their tracks. Pure. */
export function parseWinners(html: string): Winner[] {
  const m = html.match(/<section id="winners"[\s\S]*?<\/section>/);
  if (!m) return [];
  const out: Winner[] = [];
  for (const li of m[0].split(/<li[ >]/).slice(1)) {
    const title = li.match(/<h3[^>]*>([\s\S]*?)<\/h3>/);
    const track = li.match(/<p[^>]*>([^<]*\bTrack\b[^<]*)<\/p>/i);
    if (title) out.push({ title: text(title[1]), track: track ? text(track[1]) : 'Winner' });
  }
  return out;
}

/** What a hacker's profile page says: role line, GitHub and LinkedIn links. Pure. */
export function parseProfilePage(html: string, slug: string, name: string, nowIso = new Date().toISOString()): HackerProfile {
  const t = text(html);
  const m = t.match(/Joined [A-Z][a-z]{2} \d{4} (.{0,160}?)(?: India| Elsewhere| Projects| USA| Bangladesh|$)/);
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  const pageName = h1 ? personName(h1[1]) : '';
  const github = [...new Set([...html.matchAll(/github\.com\/([A-Za-z0-9-]+)"/g)].map((x) => x[1]))];
  const linkedin = [...new Set([...html.matchAll(/linkedin\.com\/in\/[A-Za-z0-9_%-]+/g)].map((x) => `https://www.${x[0]}`))];
  return { slug, name: pageName || name, role: m ? m[1].trim() : '', github, linkedin, fetchedAt: nowIso, v: PROFILE_VERSION };
}

/**
 * The campus a stated college maps to. Students write these many ways:
 * "DY Patil" and "Ajeenkya" are ADYPU (Pune), "S-Vyasa" is SVYASA
 * (Bengaluru), "St Mary's" is SMRU (Hyderabad), "RU" is Rishihood (Sonipat).
 * Dr D. Y. Patil Vidyapeeth's online programme is a different university.
 */
export function campusFromCollege(role: string): CampusOrNst | null {
  const r = role.toLowerCase();
  if (!r) return null;
  if (/vidyapeeth|online/.test(r) && /patil/.test(r)) return null;
  if (/rishihood/.test(r)) return 'Rishihood';
  if (/ajeenkya|adypu|d\.?\s?y\.?\s?patil/.test(r)) return 'ADYPU';
  if (/s-?vyasa|yoga anusandhana|vivekananda yoga/.test(r)) return 'SVYASA';
  if (/\bsmru\b|st\.?\s?marr?[yi]'?s/.test(r)) return 'SMRU';
  if (/newton school|\bnst\b/.test(r)) return r.includes('pune') ? 'ADYPU' : r.includes('bangalore') || r.includes('bengaluru') ? 'SVYASA' : r.includes('hyderabad') ? 'SMRU' : r.includes('sonipat') || r.includes('sonepat') ? 'Rishihood' : 'NST';
  return null;
}

/** The GitHub owner of a card link, if it is a repository link. */
const repoOwner = (url: string): string | null => {
  const m = url.match(/^https?:\/\/github\.com\/([A-Za-z0-9-]+)\/[A-Za-z0-9_.-]+/);
  return m ? m[1] : null;
};

/**
 * Which listed projects are ours, and who on them is ours. Pure. A member
 * counts when their profile's GitHub is on the roster, when a repository
 * owner on the card is on the roster and shares their name, or when their
 * stated college is one of the campuses. A project counts when any member
 * does; other members are listed as they are, with no campus.
 */
export function buildSubmissions(
  hackathon: string,
  projects: ListedProject[],
  profiles: Map<string, HackerProfile>,
  roster: Pick<Student, 'github' | 'name' | 'campus' | 'year'>[],
): Submission[] {
  const byLogin = new Map(roster.map((s) => [s.github.toLowerCase(), s]));
  const norm = (n: string) => n.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
  // Roster names (from the campus workbook) grouped by normalised name: a
  // member whose name is unique on the roster AND whose stated college is
  // that student's campus is that student. Name alone is never enough;
  // the roster has seven Ayush Kumars.
  const byName = new Map<string, typeof roster>();
  for (const s of roster) if (s.name) byName.set(norm(s.name), [...(byName.get(norm(s.name)) ?? []), s]);
  const out: Submission[] = [];
  const keys = new Set<string>();
  for (const p of projects) {
    const owners = p.links.map((l) => repoOwner(l.url)).filter((o): o is string => Boolean(o));
    const members: SubmissionMember[] = [];
    const why: string[] = [];
    for (const m of p.members) {
      const prof = profiles.get(m.slug);
      // The profile page's heading is the person's own spelling; a listing may only have the handle.
      const name = prof?.name && prof.name !== prof.slug ? prof.name : m.name;
      const member: SubmissionMember = { name, slug: m.slug, role: prof?.role ?? '', campus: null, onRoster: false };
      if (prof?.linkedin[0]) member.linkedin = prof.linkedin[0];
      const logins = [...(prof?.github ?? []), ...owners.filter((o) => norm(byLogin.get(o.toLowerCase())?.name ?? '') === norm(m.name) || p.members.length === 1)];
      let hit = logins.map((l) => byLogin.get(l.toLowerCase())).find(Boolean);
      if (!hit) {
        const sameName = byName.get(norm(name)) ?? [];
        const campus = campusFromCollege(member.role);
        if (sameName.length === 1 && campus && (campus === 'NST' || sameName[0].campus === campus)) hit = sameName[0];
      }
      if (hit) {
        member.github = hit.github;
        member.onRoster = true;
        member.campus = hit.campus ?? campusFromCollege(member.role);
        member.year = hit.year;
        why.push(`${name}: @${hit.github} is on the roster`);
      } else {
        const campus = campusFromCollege(member.role);
        if (campus) {
          member.campus = campus;
          if (prof?.github[0]) member.github = prof.github[0];
          why.push(`${name}: "${member.role}"`);
        } else if (prof?.github[0]) member.github = prof.github[0];
      }
      members.push(member);
    }
    if (!members.some((m) => m.campus || m.onRoster)) continue;
    let key = `${hackathon}/${slugify(p.title)}`;
    for (let i = 2; keys.has(key); i++) key = `${hackathon}/${slugify(p.title)}-${i}`;
    keys.add(key);
    out.push({ key, hackathon, title: p.title, blurb: p.blurb, team: p.team, members, links: p.links, ...(p.track ? { track: p.track } : {}), why: why.join(' · ') });
  }
  return out;
}

export const EMPTY_OVERRIDES: HackathonOverrides = { hidden: [], awards: {}, manual: {}, members: {} };

/** The award a submission carries: what an admin set, else the listing's judges' pick for that title. Pure. */
export function awardFor(h: Pick<Hackathon, 'winners'>, s: Pick<Submission, 'key' | 'title'>, o: Pick<HackathonOverrides, 'awards'>): string | undefined {
  if (o.awards[s.key]) return o.awards[s.key];
  const w = h.winners?.find((x) => x.title.trim().toLowerCase() === s.title.trim().toLowerCase());
  return w ? (/winner/i.test(w.track) ? w.track : `${w.track} winner`) : undefined;
}

/** Submissions a visitor sees: scanned plus hand-added, hidden ones removed, awards attached, awarded first. Pure. */
export function publicSubmissions(h: Hackathon, o: HackathonOverrides): Array<Submission & { award?: string }> {
  const hidden = new Set(o.hidden);
  return [...h.submissions, ...(o.manual?.[h.slug] ?? [])]
    .filter((s) => !hidden.has(s.key))
    .map((s) => {
      const award = awardFor(h, s, o);
      const members = s.members.map((m) => o.members?.[memberKey(s.key, m.slug)] ?? m);
      return { ...s, members, ...(award ? { award } : {}) };
    })
    .sort((a, b) => Number(Boolean(b.award)) - Number(Boolean(a.award)) || a.title.localeCompare(b.title));
}

/**
 * A submission an admin types in: members are GitHub logins, resolved
 * against the roster for name, campus and year. Pure.
 */
export function manualSubmission(
  hackathon: string,
  input: { title: string; blurb?: string; team?: string; githubs: string[]; links?: Array<{ label: string; url: string }> },
  roster: Pick<Student, 'github' | 'name' | 'campus' | 'year'>[],
  existingKeys: Set<string> = new Set(),
): Submission {
  const byLogin = new Map(roster.map((s) => [s.github.toLowerCase(), s]));
  const members: SubmissionMember[] = input.githubs
    .map((g) => g.trim().replace(/^@/, ''))
    .filter(Boolean)
    .map((g) => {
      const st = byLogin.get(g.toLowerCase());
      return { name: st?.name || g, slug: `github:${g}`, role: '', campus: st?.campus ?? null, year: st?.year, github: st?.github ?? g, onRoster: Boolean(st) };
    });
  let key = `${hackathon}/${slugify(input.title)}`;
  for (let i = 2; existingKeys.has(key); i++) key = `${hackathon}/${slugify(input.title)}-${i}`;
  return { key, hackathon, title: input.title.trim(), blurb: (input.blurb ?? '').trim(), team: (input.team ?? '').trim(), members, links: (input.links ?? []).filter((l) => l.url), why: 'added by an admin' };
}

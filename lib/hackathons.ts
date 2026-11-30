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
}

export interface HackerProfile {
  slug: string;
  name: string;
  /** "Student at Rishihood University", "SWE at …"; '' when unknown; '(profile not found)' for a 404. */
  role: string;
  github: string[];
  linkedin: string[];
  fetchedAt: string;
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
  /** Why it counts: one line, for the admin table. */
  why: string;
}

export interface Hackathon extends HackathonRef {
  url: string;
  scannedAt?: string;
  projectsTotal?: number;
  profilesTotal?: number;
  submissions: Submission[];
}

export interface HackathonOverrides {
  /** Submission keys an admin hid (same-name students from elsewhere, etc.). */
  hidden: string[];
  /** Submission key → award text ("1st place", "Winner, Track 02"). */
  awards: Record<string, string>;
}

const decode = (s: string) =>
  s.replace(/&#x27;/g, "'").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
const text = (s: string) => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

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

/** Every project card on a hackathon's projects page. Pure. */
export function parseProjectsPage(html: string): ListedProject[] {
  const cards = html.split(/<h3 class="[^"]*">/).slice(1);
  const out: ListedProject[] = [];
  for (const c of cards) {
    const title = text(c.split('</h3>')[0]);
    if (!title || title === 'Company') continue; // the page's submitter directory, not a project
    const blurbM = c.match(/<p class="[^"]*line-clamp[^"]*">([\s\S]*?)<\/p>/);
    const teamM = c.match(/<span class="font-medium text-foreground">([^<]*)<\/span>/);
    const members = [...c.matchAll(/<a class="transition-colors[^"]*" href="\/([^"]+)">([^<]+)<\/a>/g)].map((m) => ({ slug: m[1], name: decode(m[2]).trim() }));
    // aria-label is "<title>: <button>"; the title may itself contain ": ", so the label is the last segment.
    const links = [...c.matchAll(/<a href="([^"]+)"[^>]*aria-label="([^"]+)"/g)].map((m) => ({ url: decode(m[1]), label: decode(m[2]).split(': ').pop()?.trim() ?? '' })).filter((l) => l.label);
    out.push({ title, blurb: blurbM ? text(blurbM[1]) : '', team: teamM ? decode(teamM[1]).trim() : '', members, links });
  }
  return out;
}

/** What a hacker's profile page says: role line, GitHub and LinkedIn links. Pure. */
export function parseProfilePage(html: string, slug: string, name: string, nowIso = new Date().toISOString()): HackerProfile {
  const t = text(html);
  const m = t.match(/Joined [A-Z][a-z]{2} \d{4} (.{0,160}?)(?: India| Elsewhere| Projects| USA| Bangladesh|$)/);
  const github = [...new Set([...html.matchAll(/github\.com\/([A-Za-z0-9-]+)"/g)].map((x) => x[1]))];
  const linkedin = [...new Set([...html.matchAll(/linkedin\.com\/in\/[A-Za-z0-9_%-]+/g)].map((x) => `https://www.${x[0]}`))];
  return { slug, name, role: m ? m[1].trim() : '', github, linkedin, fetchedAt: nowIso };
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
      const member: SubmissionMember = { name: m.name, slug: m.slug, role: prof?.role ?? '', campus: null, onRoster: false };
      if (prof?.linkedin[0]) member.linkedin = prof.linkedin[0];
      const logins = [...(prof?.github ?? []), ...owners.filter((o) => norm(byLogin.get(o.toLowerCase())?.name ?? '') === norm(m.name) || p.members.length === 1)];
      let hit = logins.map((l) => byLogin.get(l.toLowerCase())).find(Boolean);
      if (!hit) {
        const sameName = byName.get(norm(m.name)) ?? [];
        const campus = campusFromCollege(member.role);
        if (sameName.length === 1 && campus && (campus === 'NST' || sameName[0].campus === campus)) hit = sameName[0];
      }
      if (hit) {
        member.github = hit.github;
        member.onRoster = true;
        member.campus = hit.campus ?? campusFromCollege(member.role);
        member.year = hit.year;
        why.push(`${m.name}: @${hit.github} is on the roster`);
      } else {
        const campus = campusFromCollege(member.role);
        if (campus) {
          member.campus = campus;
          if (prof?.github[0]) member.github = prof.github[0];
          why.push(`${m.name}: "${member.role}"`);
        } else if (prof?.github[0]) member.github = prof.github[0];
      }
      members.push(member);
    }
    if (!members.some((m) => m.campus || m.onRoster)) continue;
    let key = `${hackathon}/${slugify(p.title)}`;
    for (let i = 2; keys.has(key); i++) key = `${hackathon}/${slugify(p.title)}-${i}`;
    keys.add(key);
    out.push({ key, hackathon, title: p.title, blurb: p.blurb, team: p.team, members, links: p.links, why: why.join(' · ') });
  }
  return out;
}

export const EMPTY_OVERRIDES: HackathonOverrides = { hidden: [], awards: {} };

/** Submissions a visitor sees: hidden ones removed, awards attached, awarded first. Pure. */
export function publicSubmissions(h: Hackathon, o: HackathonOverrides): Array<Submission & { award?: string }> {
  const hidden = new Set(o.hidden);
  return h.submissions
    .filter((s) => !hidden.has(s.key))
    .map((s) => ({ ...s, ...(o.awards[s.key] ? { award: o.awards[s.key] } : {}) }))
    .sort((a, b) => Number(Boolean(b.award)) - Number(Boolean(a.award)) || a.title.localeCompare(b.title));
}

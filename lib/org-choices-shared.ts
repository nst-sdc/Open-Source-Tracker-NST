/**
 * lib/org-choices-shared.ts
 *
 * "My organisations": the organisations a signed-in person says they are
 * focusing on, at most five. Client-safe types and the pure rules; the
 * storage is in lib/org-choices.ts.
 */

/** Nobody can choose more than this many organisations. */
export const MAX_ORG_CHOICES = 5;

/** A card's login: a GitHub account, or the dataset slug of an organisation without one. */
export const ORG_LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,59})$/;

export interface OrgChoice {
  /** The organisation card's login, as the organisations page spells it. */
  login: string;
  /** Its name on the card when it was chosen. */
  name: string;
  addedAt: string;
}

export interface UserChoices {
  /** GitHub login of the person, as GitHub spells it. */
  github: string;
  name?: string;
  avatarUrl?: string;
  /** Oldest first, at most MAX_ORG_CHOICES. */
  orgs: OrgChoice[];
  updatedAt: string;
}

export type ChoiceRefusal = 'invalid' | 'full' | 'duplicate';

export const REFUSAL_TEXT: Record<ChoiceRefusal, string> = {
  invalid: 'That is not an organisation on this page.',
  full: `You can choose at most ${MAX_ORG_CHOICES} organisations. Remove one first.`,
  duplicate: 'That organisation is already in your list.',
};

/** Add one organisation, or say why not. Never changes the list it was given. */
export function addChoice(orgs: ReadonlyArray<OrgChoice>, org: { login: string; name: string }, now: Date): { ok: true; orgs: OrgChoice[] } | { ok: false; reason: ChoiceRefusal } {
  const clean = org.login.trim();
  if (!ORG_LOGIN_RE.test(clean)) return { ok: false, reason: 'invalid' };
  if (orgs.some((o) => o.login.toLowerCase() === clean.toLowerCase())) return { ok: false, reason: 'duplicate' };
  if (orgs.length >= MAX_ORG_CHOICES) return { ok: false, reason: 'full' };
  return { ok: true, orgs: [...orgs, { login: clean, name: org.name.trim() || clean, addedAt: now.toISOString() }] };
}

export function removeChoice(orgs: ReadonlyArray<OrgChoice>, login: string): OrgChoice[] {
  const lower = login.trim().toLowerCase();
  return orgs.filter((o) => o.login.toLowerCase() !== lower);
}

export interface OrgTally { login: string; name: string; /** People who chose it. */ people: string[] }

export interface Spread {
  /** People with at least one choice. */
  people: number;
  /** Choices in total (a person counts once per organisation). */
  picks: number;
  /** Organisations chosen by at least one person, most chosen first. */
  orgs: OrgTally[];
  /** Organisations only one person chose. */
  soloOrgs: number;
  /** Share of all choices that went to the three most chosen organisations (0-100). */
  topThreeShare: number;
}

/**
 * How the choices are spread over organisations: who chose what, how many
 * organisations have a single person, and how much of everything sits in
 * the three most chosen. All counts, no score.
 */
export function spreadOf(all: ReadonlyArray<UserChoices>): Spread {
  const byOrg = new Map<string, OrgTally>();
  let people = 0, picks = 0;
  for (const u of all) {
    if (!u.orgs.length) continue;
    people += 1;
    for (const o of u.orgs) {
      picks += 1;
      const key = o.login.toLowerCase();
      const row = byOrg.get(key) ?? { login: o.login, name: o.name || o.login, people: [] };
      row.people.push(u.github);
      byOrg.set(key, row);
    }
  }
  const orgs = [...byOrg.values()].sort((a, b) => b.people.length - a.people.length || a.login.localeCompare(b.login));
  const top = orgs.slice(0, 3).reduce((n, o) => n + o.people.length, 0);
  return { people, picks, orgs, soloOrgs: orgs.filter((o) => o.people.length === 1).length, topThreeShare: picks ? Math.round((top / picks) * 100) : 0 };
}

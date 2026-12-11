/**
 * lib/org-choices-known.ts
 *
 * Which organisations can be chosen: exactly the cards the organisations
 * page shows. Built the same way the page builds them, so a choice can
 * never name something a visitor could not have opened there.
 */
import { readOrgIndex } from './org-index';
import { getOrgCache } from './org-cache';
import { getVouchedOrgs } from './kv-vouched-orgs';
import { getStudentsKV } from './kv-students';
import { getRepoCache } from './repo-cache';
import { buildOrgExplorer } from './org-explorer';

type Card = { login: string; name: string };

/**
 * Building the explorer reads the org index, the repo cache and the roster,
 * which is far too much to do on every "add" when a whole class is choosing
 * at once. The list of cards changes rarely, so each pod keeps it for a few
 * minutes; concurrent callers share one build.
 */
const CARDS_TTL_MS = 5 * 60 * 1000;
let cards: { at: number; byLogin: Map<string, Card> } | null = null;
let building: Promise<Map<string, Card>> | null = null;

async function buildCards(): Promise<Map<string, Card>> {
  const [index, orgCache, vouched, students, repoCache] = await Promise.all([readOrgIndex(), getOrgCache(), getVouchedOrgs(), getStudentsKV(), getRepoCache()]);
  const data = buildOrgExplorer({ index, orgCache, repoCache, vouched: vouched.map((v) => v.login), roster: new Set(students.map((s) => s.github.toLowerCase())) });
  return new Map(data.cards.map((c) => [c.login.toLowerCase(), { login: c.login, name: c.name }]));
}

async function knownCards(now: number): Promise<Map<string, Card>> {
  if (cards && now - cards.at < CARDS_TTL_MS) return cards.byLogin;
  building ??= buildCards()
    .then((byLogin) => {
      // An empty build means the stores did not answer; keep the last good list rather than refuse everyone.
      if (byLogin.size > 0 || !cards) cards = { at: now, byLogin };
      else cards.at = now;
      return cards.byLogin;
    })
    .finally(() => { building = null; });
  return building;
}

/** Test hook: forget the kept list. */
export function resetKnownCards(): void { cards = null; building = null; }

/** The card for a login as the page spells it, or null when the page has no such organisation. */
export async function explorerCard(login: string, now = Date.now()): Promise<Card | null> {
  return (await knownCards(now)).get(login.trim().toLowerCase()) ?? null;
}

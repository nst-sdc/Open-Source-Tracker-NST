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

/** The card for a login as the page spells it, or null when the page has no such organisation. */
export async function explorerCard(login: string): Promise<{ login: string; name: string } | null> {
  const [index, orgCache, vouched, students, repoCache] = await Promise.all([readOrgIndex(), getOrgCache(), getVouchedOrgs(), getStudentsKV(), getRepoCache()]);
  const data = buildOrgExplorer({ index, orgCache, repoCache, vouched: vouched.map((v) => v.login), roster: new Set(students.map((s) => s.github.toLowerCase())) });
  const lower = login.trim().toLowerCase();
  const card = data.cards.find((c) => c.login.toLowerCase() === lower);
  return card ? { login: card.login, name: card.name } : null;
}

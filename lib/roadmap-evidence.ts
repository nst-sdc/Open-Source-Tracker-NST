/**
 * lib/roadmap-evidence.ts
 *
 * Turns what the tracker already stores about a student (their cached
 * profile's pull requests and issues, and their My organisations list) into
 * roadmap evidence (lib/roadmap-checks.ts). The only GitHub call is the shared
 * Open Source Dojo list (lib/dojo.ts), cached for ten minutes for everyone; a
 * student whose profile has not been refreshed yet simply has no evidence.
 */
import type { ProfileCacheEntry } from './profile-cache';
import { readProfileCache } from './profile-cache';
import { readChoices } from './org-choices';
import { buildEvidence, ownerOf, type ActivityItem, type Evidence } from './roadmap-checks';
import { dojoQuestsOf, readDojo } from './dojo';

export function evidenceFromCache(
  login: string,
  flags: { signedIn: boolean; onRoster: boolean },
  cache: Pick<ProfileCacheEntry, 'prs' | 'issues'> | null,
  chosen: ReadonlyArray<{ login: string; name: string }>,
  dojo: ReadonlyArray<number> = [],
): Evidence {
  const prs: ActivityItem[] = [];
  for (const p of cache?.prs ?? []) {
    const owner = ownerOf(p.repository_url);
    if (owner) prs.push({ owner, createdAt: p.created_at ?? '', merged: !!p.pull_request?.merged_at });
  }
  const issues: ActivityItem[] = [];
  for (const i of cache?.issues ?? []) {
    const owner = ownerOf(i.repository_url);
    if (owner) issues.push({ owner, createdAt: i.created_at ?? '' });
  }
  return buildEvidence({ login, ...flags, chosen, prs, issues, dojo });
}

/** The signed-in person's own evidence. */
export async function evidenceFor(login: string, onRoster: boolean): Promise<Evidence> {
  const [cache, choices, dojo] = await Promise.all([
    readProfileCache(login).catch(() => null),
    readChoices(login).catch(() => ({ ok: false, choices: null })),
    readDojo().catch(() => null),
  ]);
  const chosen = (choices.choices?.orgs ?? []).map((o) => ({ login: o.login, name: o.name }));
  return evidenceFromCache(login, { signedIn: true, onRoster }, cache, chosen, dojo ? dojoQuestsOf(dojo, login) : []);
}

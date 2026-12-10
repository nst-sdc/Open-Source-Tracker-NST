/**
 * lib/org-choices.ts
 *
 * Storage for "My organisations" (lib/org-choices-shared.ts has the rules).
 * One key per person, so two people saving at once never overwrite each
 * other, plus an index of who has a list, for the admin page.
 */
import { kvRead, kvSet } from './kv';
import { addChoice, removeChoice, type ChoiceRefusal, type UserChoices } from './org-choices-shared';

export * from './org-choices-shared';

const keyFor = (github: string) => `org_choices:${github.toLowerCase()}`;
const INDEX_KEY = 'org_choices_index';

export type SaveResult = { ok: true; choices: UserChoices } | { ok: false; reason: ChoiceRefusal | 'unavailable' };

/** A person's list; `ok: false` means the store did not answer, which is not the same as an empty list. */
export async function readChoices(github: string): Promise<{ ok: boolean; choices: UserChoices | null }> {
  const { ok, value } = await kvRead<UserChoices>(keyFor(github));
  return { ok, choices: value && Array.isArray(value.orgs) ? value : null };
}

async function remember(github: string): Promise<void> {
  const { ok, value } = await kvRead<string[]>(INDEX_KEY);
  // A store that did not answer is never treated as an empty index: the next save adds the name.
  if (!ok) return;
  const list = Array.isArray(value) ? value : [];
  const lower = github.toLowerCase();
  if (!list.includes(lower)) await kvSet(INDEX_KEY, [...list, lower]);
}

async function save(who: { github: string; name?: string; avatarUrl?: string }, orgs: UserChoices['orgs'], now: Date): Promise<SaveResult> {
  const choices: UserChoices = { github: who.github, ...(who.name ? { name: who.name } : {}), ...(who.avatarUrl ? { avatarUrl: who.avatarUrl } : {}), orgs, updatedAt: now.toISOString() };
  if (!(await kvSet(keyFor(who.github), choices))) return { ok: false, reason: 'unavailable' };
  await remember(who.github);
  return { ok: true, choices };
}

/** Add an organisation to the signed-in person's own list. */
export async function chooseOrg(who: { github: string; name?: string; avatarUrl?: string }, org: { login: string; name: string }, now = new Date()): Promise<SaveResult> {
  const cur = await readChoices(who.github);
  if (!cur.ok) return { ok: false, reason: 'unavailable' };
  const next = addChoice(cur.choices?.orgs ?? [], org, now);
  if (!next.ok) return next;
  return save(who, next.orgs, now);
}

/** Remove an organisation from a person's list (their own, or by an admin). Removing one that is not there is fine. */
export async function unchooseOrg(github: string, login: string, now = new Date()): Promise<SaveResult> {
  const cur = await readChoices(github);
  if (!cur.ok) return { ok: false, reason: 'unavailable' };
  const base = cur.choices ?? { github, orgs: [], updatedAt: now.toISOString() };
  return save(base, removeChoice(base.orgs, login), now);
}

/** Everyone's lists, for the admin page. People whose list is empty are left out. */
export async function allChoices(): Promise<{ ok: boolean; all: UserChoices[] }> {
  const { ok, value } = await kvRead<string[]>(INDEX_KEY);
  if (!ok) return { ok: false, all: [] };
  const rows = await Promise.all((Array.isArray(value) ? value : []).map((g) => readChoices(g)));
  if (rows.some((r) => !r.ok)) return { ok: false, all: [] };
  const all = rows.map((r) => r.choices).filter((c): c is UserChoices => !!c && c.orgs.length > 0);
  return { ok: true, all: all.sort((a, b) => a.github.localeCompare(b.github)) };
}

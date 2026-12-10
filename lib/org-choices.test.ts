import { describe, expect, it } from 'vitest';
import { MAX_ORG_CHOICES, addChoice, removeChoice, spreadOf, type OrgChoice, type UserChoices } from './org-choices-shared';

const NOW = new Date('2026-12-10T10:00:00Z');
const pick = (login: string): OrgChoice => ({ login, name: login, addedAt: NOW.toISOString() });

describe('addChoice', () => {
  it('adds an organisation with the name from its card', () => {
    const r = addChoice([], { login: 'zulip', name: 'Zulip' }, NOW);
    expect(r).toEqual({ ok: true, orgs: [{ login: 'zulip', name: 'Zulip', addedAt: NOW.toISOString() }] });
  });

  it('refuses a sixth organisation', () => {
    const five = ['a1', 'b1', 'c1', 'd1', 'e1'].map(pick);
    expect(five).toHaveLength(MAX_ORG_CHOICES);
    expect(addChoice(five, { login: 'f1', name: 'F' }, NOW)).toEqual({ ok: false, reason: 'full' });
  });

  it('refuses the same organisation twice, whatever the capitals', () => {
    expect(addChoice([pick('Zulip')], { login: 'zulip', name: 'Zulip' }, NOW)).toEqual({ ok: false, reason: 'duplicate' });
  });

  it('refuses something that cannot be a login', () => {
    expect(addChoice([], { login: '<script>', name: 'x' }, NOW)).toEqual({ ok: false, reason: 'invalid' });
    expect(addChoice([], { login: '', name: 'x' }, NOW)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('leaves the list it was given untouched', () => {
    const orgs = [pick('zulip')];
    addChoice(orgs, { login: 'cncf', name: 'CNCF' }, NOW);
    expect(orgs).toHaveLength(1);
  });
});

describe('removeChoice', () => {
  it('removes by login whatever the capitals, and ignores one that is not there', () => {
    expect(removeChoice([pick('Zulip'), pick('cncf')], 'zulip').map((o) => o.login)).toEqual(['cncf']);
    expect(removeChoice([pick('cncf')], 'kubernetes')).toHaveLength(1);
  });
});

describe('spreadOf', () => {
  const user = (github: string, ...orgs: string[]): UserChoices => ({ github, orgs: orgs.map(pick), updatedAt: NOW.toISOString() });

  it('counts people, choices, and who chose each organisation', () => {
    const s = spreadOf([user('asha', 'zulip', 'cncf'), user('ravi', 'zulip'), user('meera', 'Zulip', 'sympy', 'cncf'), user('empty')]);
    expect(s.people).toBe(3);
    expect(s.picks).toBe(6);
    expect(s.orgs.map((o) => [o.login, o.people.length])).toEqual([['zulip', 3], ['cncf', 2], ['sympy', 1]]);
    expect(s.orgs[0].people).toEqual(['asha', 'ravi', 'meera']);
    expect(s.soloOrgs).toBe(1);
    expect(s.topThreeShare).toBe(100);
  });

  it('shows crowding: most choices in a few organisations', () => {
    const s = spreadOf([user('p1', 'a1', 'b1', 'c1', 'd1'), user('p2', 'a1', 'b1', 'c1', 'e1'), user('p3', 'a1', 'b1', 'f1')]);
    // a1 3, b1 3, c1 2 of 11 choices
    expect(s.topThreeShare).toBe(73);
    expect(s.soloOrgs).toBe(3);
  });

  it('is all zeros when nobody has chosen', () => {
    expect(spreadOf([])).toEqual({ people: 0, picks: 0, orgs: [], soloOrgs: 0, topThreeShare: 0 });
  });
});

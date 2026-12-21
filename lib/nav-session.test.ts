import { describe, it, expect } from 'vitest';
import { nextNavSession, SIGNED_OUT } from './nav-session';

const alice = {
  authenticated: true,
  user: { username: 'alice', name: 'Alice', avatarUrl: 'https://example.test/a.png' },
};

describe('nextNavSession', () => {
  it('shows the sign-in button when the first check comes back unknown', () => {
    expect(nextNavSession(null, { authenticated: false, unknown: true })).toEqual(SIGNED_OUT);
  });

  it('shows the sign-in button when the first check fails outright', () => {
    expect(nextNavSession(null, null)).toEqual(SIGNED_OUT);
  });

  it('keeps a signed-in student signed in through an unknown check', () => {
    expect(nextNavSession(alice, { authenticated: false, unknown: true })).toBe(alice);
    expect(nextNavSession(alice, null)).toBe(alice);
  });

  it('takes a definite answer over whatever was shown before', () => {
    expect(nextNavSession(alice, SIGNED_OUT)).toEqual(SIGNED_OUT);
    expect(nextNavSession(SIGNED_OUT, alice)).toBe(alice);
    expect(nextNavSession(null, alice)).toBe(alice);
  });
});

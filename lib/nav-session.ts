/**
 * lib/nav-session.ts
 *
 * Decides what the navigation shows after a session check, given what it
 * showed before. Kept out of the component so the rule is unit-testable.
 *
 * The rule: a check that could not reach GitHub (`unknown`), a non-OK
 * response, or a network error never signs a student out — but when the nav
 * has nothing yet (first load), it must still settle on *something*, or the
 * student sees neither a Sign In button nor their profile. That blank state
 * is what a signed-in student saw whenever the first check of a visit came
 * back `unknown`.
 */

export interface NavSession {
  authenticated: boolean;
  unknown?: boolean;
  user?: {
    username: string;
    name: string;
    avatarUrl: string;
  };
}

export const SIGNED_OUT: NavSession = { authenticated: false };

/** `result` is the parsed session response, or null when the request failed. */
export function nextNavSession(prev: NavSession | null, result: NavSession | null): NavSession {
  if (result && !result.unknown) return result;
  return prev ?? SIGNED_OUT;
}

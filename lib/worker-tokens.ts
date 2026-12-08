/**
 * Which GitHub tokens a refresh tick may hand to its workers.
 *
 * The pool holds one OAuth token per signed-in login, and the system
 * GITHUB_TOKEN is added on top. GitHub's quota is per *account*, not per
 * token, so two tokens from one account give no extra budget: handing both
 * to workers only means that account carries a double share of the tick.
 * A token whose account is nearly spent is left out too, so the account
 * keeps room for its owner's sign-in and page reads during the hour.
 */

export type TokenCandidate = {
  token: string;
  /** GitHub login of the account the token belongs to; null when unknown. */
  login: string | null;
  source: 'system' | 'pool';
};

/** Remaining calls in the two buckets a refresh uses; null when the lookup failed. */
export type TokenBudget = { core: number; search: number } | null;

/** Core calls an account must have left before a worker may use it this tick. */
export const WORKER_MIN_CORE_REMAINING = 500;

export type SkippedToken = { login: string | null; source: TokenCandidate['source']; reason: string };

export function selectWorkerTokens(
  candidates: TokenCandidate[],
  budgetOf: (token: string) => TokenBudget,
  minCore: number = WORKER_MIN_CORE_REMAINING,
): { tokens: string[]; skipped: SkippedToken[] } {
  const tokens: string[] = [];
  const skipped: SkippedToken[] = [];
  const seenTokens = new Set<string>();
  const seenLogins = new Set<string>();

  // System token first, so a pool entry for the same account is the one dropped.
  const ordered = [...candidates].sort((a, b) => (a.source === b.source ? 0 : a.source === 'system' ? -1 : 1));

  for (const c of ordered) {
    if (!c.token) continue;
    if (seenTokens.has(c.token)) continue;
    seenTokens.add(c.token);

    const login = c.login?.toLowerCase() ?? null;
    if (login && seenLogins.has(login)) {
      skipped.push({ login: c.login, source: c.source, reason: 'same account as another token' });
      continue;
    }

    const budget = budgetOf(c.token);
    if (budget && (budget.core < minCore || budget.search === 0)) {
      skipped.push({
        login: c.login,
        source: c.source,
        reason: `quota low (core ${budget.core}, search ${budget.search})`,
      });
      continue;
    }

    if (login) seenLogins.add(login);
    tokens.push(c.token);
  }

  return { tokens, skipped };
}

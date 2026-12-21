import { beforeEach, describe, expect, it, vi } from 'vitest';

const build = vi.hoisted(() => vi.fn());
vi.mock('./org-index', () => ({ readOrgIndex: vi.fn(async () => ({})) }));
vi.mock('./org-cache', () => ({ getOrgCache: vi.fn(async () => ({})) }));
vi.mock('./kv-vouched-orgs', () => ({ getVouchedOrgs: vi.fn(async () => []) }));
vi.mock('./kv-students', () => ({ getStudentsKV: vi.fn(async () => []) }));
vi.mock('./repo-cache', () => ({ getRepoCache: vi.fn(async () => ({})) }));
vi.mock('./org-explorer', () => ({ buildOrgExplorer: build }));

const { explorerCard, resetKnownCards } = await import('./org-choices-known');
const MIN = 60 * 1000;

beforeEach(() => {
  resetKnownCards();
  build.mockReset();
  build.mockReturnValue({ cards: [{ login: 'Zulip', name: 'Zulip' }] });
});

describe('explorerCard', () => {
  it('finds a card whatever the capitals, and nothing for an unknown login', async () => {
    expect(await explorerCard('zulip', 0)).toEqual({ login: 'Zulip', name: 'Zulip' });
    expect(await explorerCard('nope', 0)).toBeNull();
  });

  it('builds the list once for a burst of callers, and again only after five minutes', async () => {
    await Promise.all(Array.from({ length: 50 }, () => explorerCard('zulip', 0)));
    await explorerCard('zulip', 4 * MIN);
    expect(build).toHaveBeenCalledTimes(1);
    await explorerCard('zulip', 6 * MIN);
    expect(build).toHaveBeenCalledTimes(2);
  });

  it('keeps the last good list when a later build comes back empty', async () => {
    await explorerCard('zulip', 0);
    build.mockReturnValue({ cards: [] });
    expect(await explorerCard('zulip', 6 * MIN)).toEqual({ login: 'Zulip', name: 'Zulip' });
  });
});

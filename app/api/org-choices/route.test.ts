import { describe, it, expect, vi, beforeEach } from 'vitest';

const { getViewer } = vi.hoisted(() => ({ getViewer: vi.fn() }));
const { explorerCard } = vi.hoisted(() => ({ explorerCard: vi.fn() }));
const store = vi.hoisted(() => new Map<string, unknown>());
const pipe = vi.hoisted(() => ({ on: false }));
const roster = vi.hoisted(() => ({ list: [] as Array<{ github: string }> }));

vi.mock('@/lib/session', () => ({ getViewer }));
vi.mock('@/lib/same-origin', () => ({ isSameOrigin: (r: Request) => r.headers.get('x-cross') !== '1' }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })), rateLimitedResponse: vi.fn() }));
vi.mock('@/lib/org-choices-known', () => ({ explorerCard }));
vi.mock('@/lib/kv', () => ({
  kvRead: vi.fn(async (k: string) => ({ ok: true, value: store.get(k) ?? null })),
  kvSet: vi.fn(async (k: string, v: unknown) => { store.set(k, JSON.parse(JSON.stringify(v))); return true; }),
  kvConfigured: () => pipe.on,
  kvPipeline: vi.fn(async (cmds: string[][]) => ({ ok: true, results: cmds.map(([, k]) => (store.has(k) ? JSON.stringify(store.get(k)) : null)) })),
}));
vi.mock('@/lib/kv-students', () => ({
  getStudentsKV: vi.fn(async () => roster.list),
  findStudent: (list: Array<{ github: string }>, login: string) => list.find((s) => s.github.toLowerCase() === login.toLowerCase()),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const { GET, POST, DELETE } = await import('./route');
const { allChoices, spreadOf } = await import('@/lib/org-choices');

const as = (login: string | null) => getViewer.mockResolvedValue(login ? { status: 'authenticated', viewer: { id: login.length, login, name: login, avatarUrl: '' } } : { status: 'anonymous' });
const add = (org: unknown, headers: Record<string, string> = {}) => POST(new Request('http://localhost/api/org-choices', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ org }) }));
const del = (org: string) => DELETE(new Request(`http://localhost/api/org-choices?org=${org}`, { method: 'DELETE' }));
const mine = async () => (await (await GET(new Request('http://localhost/api/org-choices'))).json()) as { signedIn: boolean; onRoster: boolean; orgs: Array<{ login: string; name: string }> };

beforeEach(() => {
  store.clear();
  pipe.on = false;
  roster.list = [{ github: 'Asha' }, { github: 'ravi' }];
  vi.clearAllMocks();
  // Every lower-case name is a card on the page, spelled with a capital there.
  explorerCard.mockImplementation(async (login: string) => (/^[a-z0-9-]+$/i.test(login) && login !== 'nope' ? { login: login.toLowerCase(), name: `Org ${login.toLowerCase()}` } : null));
});

describe('/api/org-choices', () => {
  it('shows nothing and saves nothing when signed out', async () => {
    as(null);
    expect(await mine()).toMatchObject({ signedIn: false, orgs: [] });
    expect((await add('zulip')).status).toBe(401);
    expect(store.size).toBe(0);
  });

  it('adds an organisation under the caller, with the login and name from the card', async () => {
    as('asha');
    const res = await add('ZULIP');
    expect(res.status).toBe(200);
    expect((await mine()).orgs).toMatchObject([{ login: 'zulip', name: 'Org zulip' }]);
  });

  it('refuses an organisation the page does not have', async () => {
    as('asha');
    expect((await add('nope')).status).toBe(400);
    expect((await add({ login: 'zulip' })).status).toBe(400);
    expect((await mine()).orgs).toEqual([]);
  });

  it('stops at five and says so', async () => {
    as('asha');
    for (const o of ['a1', 'b1', 'c1', 'd1', 'e1']) expect((await add(o)).status).toBe(200);
    const sixth = await add('f1');
    expect(sixth.status).toBe(409);
    expect(await sixth.json()).toMatchObject({ reason: 'full' });
    expect((await mine()).orgs).toHaveLength(5);
    // Removing one makes room again.
    expect((await del('c1')).status).toBe(200);
    expect((await add('f1')).status).toBe(200);
    expect((await mine()).orgs.map((o) => o.login)).toEqual(['a1', 'b1', 'd1', 'e1', 'f1']);
  });

  it('refuses the same organisation twice', async () => {
    as('asha');
    await add('zulip');
    expect((await add('zulip')).status).toBe(409);
  });

  it('lets only students on the roster choose; anyone else can still look', async () => {
    as('visitor');
    expect(await mine()).toMatchObject({ signedIn: true, onRoster: false, orgs: [] });
    const res = await add('zulip');
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ reason: 'not-on-roster' });
    expect((await del('zulip')).status).toBe(403);
    expect(store.size).toBe(0);
    as('asha');
    expect(await mine()).toMatchObject({ signedIn: true, onRoster: true });
  });

  it('refuses a request from another origin', async () => {
    as('asha');
    expect((await add('zulip', { 'x-cross': '1' })).status).toBe(403);
  });

  it('keeps each person to their own list, and the admin view sees everyone', async () => {
    as('asha'); await add('zulip'); await add('cncf');
    as('ravi'); await add('zulip');
    expect((await mine()).orgs.map((o) => o.login)).toEqual(['zulip']);
    const { ok, all } = await allChoices();
    expect(ok).toBe(true);
    expect(all.map((u) => [u.github, u.orgs.length])).toEqual([['asha', 2], ['ravi', 1]]);
    expect(spreadOf(all).orgs.map((o) => [o.login, o.people])).toEqual([['zulip', ['asha', 'ravi']], ['cncf', ['asha']]]);
  });

  it('still lists a student whose name fell out of the index, when the roster is checked too', async () => {
    as('Asha'); await add('zulip');
    as('ravi'); await add('django');
    store.set('org_choices_index', ['asha']); // two saves at once lost ravi's entry
    expect((await allChoices()).all.map((p) => p.github)).toEqual(['Asha']);
    for (const on of [false, true]) {
      pipe.on = on; // disk fallback, then the real store's single round trip
      const { ok, all } = await allChoices(roster.list.map((s) => s.github));
      expect(ok).toBe(true);
      expect(all.map((p) => p.github)).toEqual(['Asha', 'ravi']);
    }
  });
});

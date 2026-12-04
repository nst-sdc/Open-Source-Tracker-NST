import { describe, it, expect, vi } from 'vitest';

vi.mock('./kv-achievers', () => ({
  getAchieversKV: async () => [
    {
      github: 'Alice',
      programs: [
        { name: 'GSoC', year: 2026, org: 'Apache' },
        { name: 'Kepler', org: 'Technical Committee', year: 2026, kind: 'maintainer', url: 'https://github.com/sustainable-computing-io/kepler' },
        { name: 'openSUSE.Asia Summit', year: 2025, kind: 'conference' },
      ],
    },
  ],
}));

import { getRecognitions, recognitionFor, KIND_LABEL } from './recognitions';

describe('getRecognitions', () => {
  it('gives maintainers their own kind and a label that names the role', async () => {
    const map = await getRecognitions();
    const alice = recognitionFor(map, 'alice')!;
    expect(alice.kinds).toEqual(['program', 'maintainer', 'conference']);
    expect(alice.items.map((i) => i.label)).toEqual([
      'GSoC · Apache · 2026',
      'Maintainer · Kepler · Technical Committee · 2026',
      'openSUSE.Asia Summit · 2025',
    ]);
    expect(alice.items[1].url).toBe('https://github.com/sustainable-computing-io/kepler');
    expect(KIND_LABEL.maintainer).toBe('Open source project maintainer');
  });
});

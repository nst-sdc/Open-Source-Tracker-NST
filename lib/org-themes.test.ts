import { describe, expect, it } from 'vitest';
import gsocOrgs from '@/data/gsoc-orgs.json';
import { ORG_THEMES } from './org-themes';

describe('org themes', () => {
  const slugs = new Set((gsocOrgs as Array<{ slug: string }>).map((o) => o.slug));
  it('every themed organisation is in the GSoC dataset', () => {
    for (const t of ORG_THEMES) for (const o of t.orgs) expect(slugs.has(o.slug), `${t.key}/${o.slug}`).toBe(true);
  });
  it('no organisation is listed twice in one theme', () => {
    for (const t of ORG_THEMES) expect(new Set(t.orgs.map((o) => o.slug)).size).toBe(t.orgs.length);
  });
  it('theme keys are unique', () => {
    expect(new Set(ORG_THEMES.map((t) => t.key)).size).toBe(ORG_THEMES.length);
  });
});

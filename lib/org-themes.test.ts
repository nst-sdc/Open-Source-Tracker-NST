import { describe, expect, it } from 'vitest';
import gsocOrgs from '@/data/gsoc-orgs.json';
import type { GsocOrg, OrgCard } from './org-explorer-types';
import { ORG_THEMES, themesOf } from './org-themes';

const all = gsocOrgs as GsocOrg[];
const bySlug = new Map(all.map((o) => [o.slug, o]));
const card = (over: Partial<OrgCard>): OrgCard => ({
  login: 'x', name: 'x', avatarUrl: '', url: '', contributors: 0, mergedPRs: 0, top: [], people: [], programs: [], tags: [], ...over,
});
const gsocCard = (slug: string) => {
  const m = bySlug.get(slug)!;
  return themesOf(card({ login: m.github ?? slug, name: m.name, gsocSlug: slug, programs: ['gsoc'] }), m);
};

describe('org themes', () => {
  it('every hand-picked slug is in the GSoC dataset', () => {
    for (const t of ORG_THEMES) for (const s of t.slugs ?? []) expect(bySlug.has(s), `${t.key}/${s}`).toBe(true);
  });

  it('theme keys are unique', () => {
    expect(new Set(ORG_THEMES.map((t) => t.key)).size).toBe(ORG_THEMES.length);
  });

  it('puts well-known organisations where a student would look', () => {
    expect(gsocCard('blender-foundation')).toEqual(expect.arrayContaining(['arts', 'edit']));
    expect(gsocCard('mixxx')).toContain('music');
    expect(gsocCard('python-software-foundation')).toContain('lang');
    expect(gsocCard('swift')).toContain('lang');
    expect(gsocCard('kotlin-foundation')).toContain('lang');
    expect(gsocCard('ardupilot')).toContain('robot');
    expect(gsocCard('sugar-labs')).toEqual(expect.arrayContaining(['learn', 'music']));
    expect(gsocCard('openstreetmap')).toContain('maps');
  });

  it('files CNCF and Summer of Bitcoin organisations by programme', () => {
    expect(themesOf(card({ programs: ['cncf'] }))).toContain('cloud');
    expect(themesOf(card({ programs: ['sob'] }))).toContain('chain');
  });

  it('short words only count as tags, never in free text', () => {
    expect(themesOf(card({ name: 'Acme', description: 'We say hi to r and ai and ci folks' }))).toEqual(['other']);
  });

  it('almost every GSoC 2025–26 organisation lands in a real theme', () => {
    const recent = all.filter((o) => o.years.some((y) => y >= 2025));
    const other = recent.filter((o) => themesOf(card({ gsocSlug: o.slug, name: o.name, programs: ['gsoc'] }), o)[0] === 'other');
    expect(other.length / recent.length).toBeLessThan(0.05);
  });
});

describe('fallbacks', () => {
  it('a project with no other signal but web code is a web project', () => {
    expect(themesOf(card({ name: 'drawDB' }), undefined, undefined, 'TypeScript')).toEqual(['web']);
    expect(themesOf(card({ name: 'drawDB' }), undefined, undefined, 'C')).toEqual(['other']);
  });
  it('a sub-organisation takes its umbrella themes, but never Programming languages', () => {
    const julia = bySlug.get('the-julia-language')!;
    const sub = card({ name: 'JuliaFoo', via: [{ slug: julia.slug, name: julia.name, listed: [2025], years: [2025], projects: 1, projectsByYear: {}, repos: {} }] });
    expect(themesOf(sub, undefined, (s) => bySlug.get(s))).not.toContain('lang');
  });
});

describe('science, health, maths and robotics', () => {
  it('splits science, medicine and maths', () => {
    expect(gsocCard('openmrs')).toContain('health');
    expect(gsocCard('sympy')).toContain('math');
    expect(gsocCard('openastronomy')).toContain('space');
    expect(gsocCard('openastronomy')).not.toContain('robot');
  });
  it('keeps robotics to robots, and chips under hardware', () => {
    expect(gsocCard('python-software-foundation')).not.toContain('robot');
    expect(gsocCard('the-freebsd-project')).not.toContain('robot');
    expect(gsocCard('open-robotics')).toContain('robot');
    expect(gsocCard('free-and-open-source-silicon-foundation')).toContain('hardware');
  });
});

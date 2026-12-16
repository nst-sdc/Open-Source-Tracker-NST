import { describe, expect, it } from 'vitest';
import researched from '@/data/org-themes.json';
import { ORG_THEMES, THEME_KEYS, themesOf } from './org-themes';

const byLogin = researched as Record<string, string[]>;

describe('org themes', () => {
  it('has unique theme keys', () => {
    expect(new Set(ORG_THEMES.map((t) => t.key)).size).toBe(ORG_THEMES.length);
  });

  it('gives every researched organisation one or two known themes', () => {
    for (const [login, themes] of Object.entries(byLogin)) {
      expect(themes.length, login).toBeGreaterThanOrEqual(1);
      expect(themes.length, login).toBeLessThanOrEqual(2);
      for (const t of themes) expect(THEME_KEYS.has(t), `${login}/${t}`).toBe(true);
      expect(login, 'keys are lower-case logins').toBe(login.toLowerCase());
    }
  });

  it('leaves very few organisations unsorted', () => {
    const other = Object.values(byLogin).filter((t) => t.includes('other')).length;
    expect(other).toBeLessThan(Object.keys(byLogin).length * 0.01);
  });

  it('places well-known organisations where their own sites say they belong', () => {
    const cases: Array<[string, string]> = [
      ['hsf', 'science'],
      ['sagemath', 'math'],
      ['python', 'lang'],
      ['blender', 'arts'],
      ['mixxxdj', 'music'],
      ['openmrs', 'health'],
      ['openastronomy', 'space'],
      ['ardupilot', 'robot'],
      ['kubernetes', 'cloud'],
    ];
    for (const [login, theme] of cases) expect(themesOf({ login }), login).toContain(theme);
  });

  it('matches logins case-insensitively and falls back to "Not sorted yet"', () => {
    expect(themesOf({ login: 'SageMath' })).toEqual(['math']);
    expect(themesOf({ login: 'no-such-org-anywhere' })).toEqual(['other']);
    expect(ORG_THEMES.find((t) => t.key === 'other')?.title).toBe('Not sorted yet');
  });
});

import { describe, expect, it } from 'vitest';
import { AI_ACCESS_WORTH, getProgramMeta } from './data';

describe('AI access for open source badges', () => {
  it('styles the known AI programmes and labels them by name', () => {
    const claude = getProgramMeta('Claude for Open Source', 'ai-access');
    expect(claude.label).toBe('Claude for Open Source');
    expect(claude.color).toContain('teal');
  });

  it('gives an AI company outside the list the same style, labelled with its own name', () => {
    const other = getProgramMeta('Some Other AI for Open Source', 'ai-access');
    expect(other.label).toBe('Some Other AI for Open Source');
    expect(other.color).toBe(getProgramMeta('Claude for Open Source', 'ai-access').color);
  });

  it('states what each known programme is worth', () => {
    expect(AI_ACCESS_WORTH['Claude for Open Source'].worth).toBe('$1,200');
    expect(AI_ACCESS_WORTH['Codex for Open Source'].worth).toBe('$600+');
  });

  it('leaves ordinary programmes and maintainers as they were', () => {
    expect(getProgramMeta('GSoC').label).toBe('Google Summer of Code');
    expect(getProgramMeta('Kepler', 'maintainer').label).toBe('Open source maintainer');
  });
});

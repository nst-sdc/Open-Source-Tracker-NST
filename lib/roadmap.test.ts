import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { DEADLINES } from './deadlines';
import { ROADMAPS, findRoadmap, stepMilestones } from './roadmap';
import { cleanDone, positionOf, withDone } from './roadmap-progress-shared';

describe('roadmaps', () => {
  it('have unique step ids and run explore → join → contribute → regular → apply → mentee → beyond', () => {
    const order = ['explore', 'join', 'contribute', 'regular', 'apply', 'mentee', 'beyond'];
    for (const r of ROADMAPS) {
      const ids = r.steps.map((s) => s.id);
      expect(new Set(ids).size, r.id).toBe(ids.length);
      const phases = r.steps.map((s) => order.indexOf(s.phase));
      expect(phases, r.id).toEqual([...phases].sort((a, b) => a - b));
      expect(r.steps[0].phase).toBe('explore');
      expect(phases, r.id).not.toContain(-1);
      expect(r.steps[r.steps.length - 1].phase).toBe('beyond');
    }
  });

  it('point at real deadlines and real milestone labels', () => {
    for (const r of ROADMAPS) {
      expect(DEADLINES.some((d) => d.id === r.deadline), r.id).toBe(true);
      for (const s of r.steps) {
        if (!s.when?.labels) continue;
        const d = DEADLINES.find((x) => x.id === s.when!.deadline);
        expect(d, `${r.id}/${s.id}`).toBeDefined();
        for (const l of s.when.labels) expect(d!.milestones.some((m) => m.label === l), `${r.id}/${s.id}: ${l}`).toBe(true);
        expect(stepMilestones(s).length).toBeGreaterThan(0);
      }
    }
  });

  it('link only to tracker pages that exist', () => {
    for (const r of ROADMAPS) for (const s of r.steps) for (const t of s.tools ?? []) {
      const page = t.href.split(/[?#]/)[0].replace(/^\//, '');
      expect(existsSync(path.join(process.cwd(), 'app', page, 'page.tsx')), `${r.id}/${s.id}: ${t.href}`).toBe(true);
    }
  });

  it('falls back to the first roadmap for an unknown id', () => {
    expect(findRoadmap('nope').id).toBe(ROADMAPS[0].id);
    expect(findRoadmap('lfx-cncf').id).toBe('lfx-cncf');
  });
});

describe('progress', () => {
  const gsoc = findRoadmap('gsoc');

  it('keeps only real step ids, once, in roadmap order', () => {
    expect(cleanDone('gsoc', ['judge', 'setup', 'judge', 'made-up', 7])).toEqual({ program: gsoc, done: ['setup', 'judge'] });
    expect(cleanDone('unknown', ['setup'])).toBeNull();
    expect(cleanDone('gsoc', 'setup')).toBeNull();
  });

  it('puts a student on the first step not yet done', () => {
    expect(positionOf(gsoc, []).current?.id).toBe('setup');
    const p = positionOf(gsoc, ['setup', 'dojo', 'find-orgs', 'get-inside']);
    expect(p.current?.id).toBe('judge');
    expect(p.number).toBe(4);
    expect(p.doneCount).toBe(4);
    const all = positionOf(gsoc, gsoc.steps.map((s) => s.id));
    expect(all.current).toBeNull();
    expect(all.doneCount).toBe(all.total);
  });

  it('keeps other roadmaps when one is saved', () => {
    const now = new Date('2026-12-14T10:00:00Z');
    const first = withDone(null, { github: 'a', name: 'A' }, 'gsoc', ['setup'], now);
    const second = withDone(first, { github: 'a' }, 'lfx-cncf', ['setup', 'find-orgs'], now);
    expect(second.done).toEqual({ gsoc: ['setup'], 'lfx-cncf': ['setup', 'find-orgs'] });
    expect(second.program).toBe('lfx-cncf');
    expect(second.name).toBe('A');
  });
});

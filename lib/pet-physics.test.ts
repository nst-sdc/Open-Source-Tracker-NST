import { describe, expect, it } from 'vitest';
import { FLOOR, firstTouch, jumpTo, shove, step, type Pet, type World } from './pet-physics';

const shape = { half: 20, tall: 48 };
const world = (ledges: World['ledges'] = []): World => ({ width: 1000, height: 600, ledges });
const pet = (over: Partial<Pet> = {}): Pet => ({ x: 500, y: 100, vx: 0, vy: 0, on: null, only: null, ...over });
const run = (p: Pet, w: World, seconds: number) => {
  const seen = { landed: 0, wall: 0, fell: 0 };
  for (let t = 0; t < seconds; t += 1 / 120) {
    const h = step(p, w, shape, 1 / 120);
    if (h.landed) seen.landed++;
    if (h.wall) seen.wall++;
    if (h.fell) seen.fell++;
  }
  return seen;
};

describe('pet physics', () => {
  it('falls, bounces a few times and comes to rest on the floor', () => {
    const p = pet();
    const seen = run(p, world(), 4);
    expect(p.on).toBe(FLOOR);
    expect(p.y).toBe(600);
    expect(p.vy).toBe(0);
    expect(seen.landed).toBeGreaterThan(1);
  });

  it('lands on a ledge under it instead of the floor', () => {
    const p = pet();
    run(p, world([{ id: 1, left: 400, right: 700, top: 300 }]), 4);
    expect(p.on).toBe(1);
    expect(p.y).toBe(300);
  });

  it('passes a ledge from below', () => {
    const p = pet({ y: 500, vy: -1400 });
    const w = world([{ id: 1, left: 400, right: 700, top: 300 }]);
    for (let i = 0; i < 40; i++) step(p, w, shape, 1 / 120);
    expect(p.y).toBeLessThan(300); // went up through it
    run(p, w, 4);
    expect(p.on).toBe(1); // and came down onto it
  });

  it('drops when pushed past the end of its ledge, onto the next one down', () => {
    const w = world([
      { id: 1, left: 400, right: 600, top: 200 },
      { id: 2, left: 550, right: 900, top: 400 },
    ]);
    const p = pet({ y: 200, on: 1, vx: 700 });
    const seen = run(p, w, 4);
    expect(seen.fell).toBe(1);
    expect(p.on).toBe(2);
    expect(p.y).toBe(400);
  });

  it('rides a ledge that moves, and falls when the ledge goes away', () => {
    const w = world([{ id: 1, left: 400, right: 600, top: 200 }]);
    const p = pet({ y: 200, on: 1 });
    w.ledges[0].top = 150;
    step(p, w, shape, 1 / 60);
    expect(p.y).toBe(150);
    w.ledges = [];
    run(p, w, 4);
    expect(p.on).toBe(FLOOR);
  });

  it('bounces off both walls when thrown hard and stays inside the window', () => {
    const p = pet({ y: 600, on: null, vx: 3000, vy: -900 });
    const w = world();
    let walls = 0;
    for (let i = 0; i < 600; i++) {
      if (step(p, w, shape, 1 / 120).wall) walls++;
      expect(p.x).toBeGreaterThanOrEqual(shape.half);
      expect(p.x).toBeLessThanOrEqual(1000 - shape.half);
      expect(p.y).toBeLessThanOrEqual(600);
      expect(p.y - shape.tall).toBeGreaterThanOrEqual(0);
    }
    expect(walls).toBeGreaterThanOrEqual(2);
    expect(p.on).toBe(FLOOR);
  });

  it('is walked along by a slow pointer beside it, without leaving the ground', () => {
    const w = world([{ id: 1, left: 100, right: 900, top: 300 }]);
    const p = pet({ y: 300, on: 1 });
    // A pointer at body height, creeping in from the left.
    for (let x = 460; x < 560; x += 2) {
      shove(p, { x, y: 300 - 24, vx: 120, vy: 0 }, shape, 26, 1 / 60);
      step(p, w, shape, 1 / 60);
    }
    expect(p.on).toBe(1);
    expect(p.y).toBe(300);
    expect(p.x).toBeGreaterThan(560); // kept ahead of the pointer
  });

  it('answers a push the same at eye height as at its shoes', () => {
    const high = pet({ y: 300, on: 1 });
    const low = pet({ y: 300, on: 1 });
    shove(high, { x: 485, y: 300 - 40, vx: 300, vy: 0 }, shape, 26, 1 / 60);
    shove(low, { x: 485, y: 300 - 8, vx: 300, vy: 0 }, shape, 26, 1 / 60);
    expect(high.vx).toBe(300); // up to the pointer's speed, no kick
    expect(low.vx).toBe(high.vx);
    expect(low.x).toBe(high.x);
  });

  it('is sent flying by a fast pointer', () => {
    const p = pet({ y: 300, on: 1 });
    const hit = shove(p, { x: 480, y: 290, vx: 2400, vy: -1200 }, shape, 26, 1 / 60);
    expect(hit).toBeGreaterThan(1000);
    expect(p.vx).toBeGreaterThan(1000);
    expect(p.on).toBeNull();
  });

  it('is not touched by a pointer out of reach', () => {
    const p = pet({ y: 300, on: 1 });
    expect(shove(p, { x: 300, y: 280, vx: 3000, vy: 0 }, shape, 26, 1 / 60)).toBe(0);
    expect(p.vx).toBe(0);
  });

  it('lets a creeping pointer come to rest on it, to be picked up', () => {
    const p = pet({ y: 300, on: 1 });
    expect(shove(p, { x: 490, y: 300 - 24, vx: 40, vy: 0 }, shape, 26, 1 / 60)).toBe(0);
    expect(p.x).toBe(500);
  });

  it('takes a fast sweep where it first touched, so the push follows the sweep', () => {
    // A sweep left to right, a little above the middle, that ends well past the pet.
    const at = firstTouch(100, 270, 900, 270, 500, 276, 26);
    expect(at.x).toBeLessThan(480);
    expect(at.y).toBe(270);
    const p = pet({ y: 300, on: 1 });
    shove(p, { ...at, vx: 3000, vy: 0 }, shape, 26, 1 / 60);
    expect(p.vx).toBeGreaterThan(2500);
  });

  it('gives the end of a path that never touches', () => {
    expect(firstTouch(0, 0, 100, 0, 500, 300, 26)).toEqual({ x: 100, y: 0 });
  });

  it('makes a long level jump across a wide window without falling short', () => {
    const w: World = { width: 2400, height: 900, ledges: [{ id: 3, left: 2000, right: 2300, top: 400 }] };
    const p = pet({ x: 200, y: 400, on: null, only: 3 });
    Object.assign(p, jumpTo(p, 2100, 400));
    run(p, w, 4);
    expect(p.on).toBe(3);
    expect(Math.abs(p.x - 2100)).toBeLessThan(40); // within a frame's travel at that speed
  });

  it('jumps onto a ledge above and to the side', () => {
    const w = world([{ id: 7, left: 700, right: 950, top: 250 }]);
    const p = pet({ x: 200, y: 600, on: null, only: 7 });
    Object.assign(p, jumpTo(p, 800, 250));
    run(p, w, 4);
    expect(p.on).toBe(7);
    expect(Math.abs(p.x - 800)).toBeLessThan(12);
  });
});

/**
 * lib/pet-physics.ts
 *
 * The small world the pet lives in: gravity, ledges it can stand on, the
 * window's walls, and the pointer that shoves it. Plain numbers in, plain
 * numbers out, so it can be tested without a browser. Distances are window
 * pixels, times are seconds, and y grows downwards.
 */

/** A ledge: the top edge of a block on the page. The pet lands on it from above and passes it from below. */
export interface Ledge {
  id: number;
  left: number;
  right: number;
  top: number;
}

/** The window's bottom edge, which is always there to land on. */
export const FLOOR = -1;

export interface Pet {
  /** The middle of the pet, across. */
  x: number;
  /** The soles of its feet. */
  y: number;
  vx: number;
  vy: number;
  /** The ledge it is standing on (FLOOR for the window's bottom), or null in the air. */
  on: number | null;
  /** While set, it is mid-jump to this ledge and passes every other one. */
  only: number | null;
}

export interface World {
  width: number;
  height: number;
  ledges: Ledge[];
}

export interface Shape {
  /** Half the pet's width: how close its middle gets to a wall. */
  half: number;
  /** Feet to the top of its head. */
  tall: number;
}

/** What happened in a step, with the speed it happened at, for the squash and the sound of it. */
export interface Happened {
  landed?: number;
  wall?: number;
  ceiling?: number;
  fell?: boolean;
}

export const GRAVITY = 2600;
export const MAX_SPEED = 3200;
/** How much speed survives a bounce. */
const FLOOR_BOUNCE = 0.42;
const WALL_BOUNCE = 0.62;
const CEILING_BOUNCE = 0.4;
/** A landing slower than this does not bounce: it stays down. */
const SETTLE_SPEED = 260;
/** How quickly sliding dies out on a ledge, and drifting in the air. */
const GROUND_DRAG = 5.5;
const AIR_DRAG = 0.25;
/** It can stand with its middle this far past the end of a ledge before it drops. */
const OVERHANG = 3;
/** A shove from the pointer gives back this much more than it took. */
const SHOVE_BOUNCE = 0.25;
/** A pointer closing in slower than this does not push: it can come to rest on the pet, to pick it up. */
const GENTLE = 80;
/** A pointer closing in faster than this starts to knock it away, and not only push it along. */
const FIRM = 700;
/** Standing, it only leaves the ground for an upward shove faster than this. */
const LIFT_SPEED = 320;

function ledgeOf(world: World, id: number): Ledge | null {
  if (id === FLOOR) return { id: FLOOR, left: -Infinity, right: Infinity, top: world.height };
  return world.ledges.find((l) => l.id === id) ?? null;
}

function cap(pet: Pet) {
  const speed = Math.hypot(pet.vx, pet.vy);
  if (speed > MAX_SPEED) {
    pet.vx *= MAX_SPEED / speed;
    pet.vy *= MAX_SPEED / speed;
  }
}

/** Move the pet forward by `dt` seconds. Changes `pet`; returns what it ran into. */
export function step(pet: Pet, world: World, shape: Shape, dt: number): Happened {
  const out: Happened = {};

  if (pet.on !== null) {
    const ledge = ledgeOf(world, pet.on);
    if (!ledge || pet.x < ledge.left - OVERHANG || pet.x > ledge.right + OVERHANG) {
      pet.on = null; // nothing under it any more
      out.fell = true;
    } else {
      pet.y = ledge.top; // a ledge that moves (the page scrolling) carries it along
      pet.vy = 0;
      pet.vx *= Math.exp(-GROUND_DRAG * dt);
      if (Math.abs(pet.vx) < 6) pet.vx = 0;
      pet.x += pet.vx * dt;
    }
  }

  if (pet.on === null) {
    const before = pet.y;
    pet.vy += GRAVITY * dt;
    if (pet.only === null) {
      pet.vx *= Math.exp(-AIR_DRAG * dt);
      cap(pet); // an aimed jump keeps the speed it was worked out with, or it would land short
    }
    pet.x += pet.vx * dt;
    pet.y += pet.vy * dt;

    if (pet.vy > 0) {
      // The highest ledge its feet passed through on the way down.
      let hit: Ledge | null = null;
      for (const ledge of world.ledges) {
        if (pet.only !== null && ledge.id !== pet.only) continue;
        if (before > ledge.top + 1 || pet.y < ledge.top) continue;
        if (pet.x < ledge.left - OVERHANG || pet.x > ledge.right + OVERHANG) continue;
        if (!hit || ledge.top < hit.top) hit = ledge;
      }
      if (!hit && pet.y >= world.height) hit = ledgeOf(world, FLOOR);
      if (hit) {
        out.landed = pet.vy;
        pet.y = hit.top;
        const aimed = pet.only !== null && hit.id === pet.only; // a jump it meant to make: it sticks the landing
        pet.only = null;
        if (aimed) {
          pet.vx = 0;
          pet.vy = 0;
          pet.on = hit.id;
        } else if (pet.vy > SETTLE_SPEED) {
          pet.vy = -pet.vy * FLOOR_BOUNCE;
          pet.vx *= 0.82;
        } else {
          pet.vy = 0;
          pet.on = hit.id;
        }
      }
    } else if (pet.y - shape.tall < 0) {
      out.ceiling = -pet.vy;
      pet.y = shape.tall;
      pet.vy = -pet.vy * CEILING_BOUNCE;
    }
  }

  if (pet.x < shape.half) {
    pet.x = shape.half;
    if (pet.vx < 0) {
      out.wall = -pet.vx;
      pet.vx = -pet.vx * WALL_BOUNCE;
    }
  } else if (pet.x > world.width - shape.half) {
    pet.x = world.width - shape.half;
    if (pet.vx > 0) {
      out.wall = pet.vx;
      pet.vx = -pet.vx * WALL_BOUNCE;
    }
  }
  return out;
}

export interface Pointer {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/**
 * The pointer as something solid: if it is inside the pet's reach, push the
 * pet out of the way and hand over the pointer's speed. A pointer moving
 * steadily walks it along; a fast one sends it flying; one that creeps up is
 * let in, so the pet can be picked up. Returns how hard it was hit (0 for no
 * touch).
 */
export function shove(pet: Pet, pointer: Pointer, shape: Shape, reach: number, dt: number): number {
  const cx = pet.x;
  const cy = pet.y - shape.tall / 2;
  let dx = cx - pointer.x;
  let dy = cy - pointer.y;
  let dist = Math.hypot(dx, dy);
  if (dist >= reach) return 0;
  if (dist < 0.001) {
    dx = 1;
    dy = 0;
    dist = 1;
  }
  let nx = dx / dist;
  let ny = dy / dist;
  // On its feet, a push from the side is a level push wherever on the body the pointer is,
  // so the pet answers the same at eye height as at its shoes. From right above, it stays put.
  // A real hit keeps its own direction, so one from below still sends the pet up.
  const hard = Math.hypot(pointer.vx, pointer.vy) > FIRM * 2;
  const level = pet.on !== null && !hard && Math.abs(dx) > 4 && Math.abs(ny) < 0.85;
  if (level) {
    nx = Math.sign(dx);
    ny = 0;
    dist = Math.abs(dx);
  }
  const closing = (pointer.vx - pet.vx) * nx + (pointer.vy - pet.vy) * ny;
  const coming = pointer.vx * nx + pointer.vy * ny;
  if (coming < GENTLE) return 0;
  if (closing > 0) {
    // A steady push only brings it up to the pointer's speed; the extra kick is for real hits.
    const kick = 1 + SHOVE_BOUNCE * Math.min(1, Math.max(0, (closing - FIRM) / FIRM));
    pet.vx += nx * closing * kick;
    pet.vy += ny * closing * kick;
  }
  // Moved clear no faster than the pointer is arriving, so it is pushed and does not jump.
  const overlap = Math.min(reach - dist, coming * dt * 1.5 + 1);
  pet.x += nx * overlap;
  if (pet.on === null) {
    pet.y += ny * overlap;
    pet.only = null; // knocked off course mid-jump
  } else if (pet.vy < -LIFT_SPEED) {
    pet.on = null; // scooped up from underneath
  } else {
    pet.vy = 0; // it cannot be pushed into the ground it stands on
  }
  cap(pet);
  return Math.max(0, closing);
}

/**
 * Where the pointer, moving from one point to another this frame, first
 * touched the pet's reach. A fast sweep covers many pixels between frames, so
 * the end of its path may already be past the pet; the hit is taken where it
 * went in, which also gives the push the direction the pointer was travelling.
 * A path that never touches, or that started inside, gives its end point.
 */
export function firstTouch(fromX: number, fromY: number, toX: number, toY: number, cx: number, cy: number, reach: number) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const fx = fromX - cx;
  const fy = fromY - cy;
  const a = dx * dx + dy * dy;
  const c = fx * fx + fy * fy - reach * reach;
  if (a === 0 || c <= 0) return { x: toX, y: toY };
  const b = 2 * (fx * dx + fy * dy);
  const disc = b * b - 4 * a * c;
  if (disc < 0) return { x: toX, y: toY };
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t < 0 || t > 1) return { x: toX, y: toY };
  // A hair inside, so it counts as a touch.
  const in_ = Math.min(1, t + 0.5 / Math.sqrt(a));
  return { x: fromX + dx * in_, y: fromY + dy * in_ };
}

/**
 * The speed to leave the ground with so as to come down on a point: up over
 * a rise `clear` pixels above the higher of the two, then down onto it.
 */
export function jumpTo(pet: Pet, toX: number, toY: number, clear = 70): { vx: number; vy: number } {
  const peak = Math.min(pet.y, toY) - clear;
  const up = Math.sqrt(2 * GRAVITY * (pet.y - peak));
  const time = up / GRAVITY + Math.sqrt((2 * (toY - peak)) / GRAVITY);
  return { vx: (toX - pet.x) / time, vy: -up };
}

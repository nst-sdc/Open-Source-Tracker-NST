'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { FLOOR, firstTouch, jumpTo, shove, step, type Ledge, type Pet } from '@/lib/pet-physics';
import { usePetMode } from './FollowToggle';
import { LogoMark } from './LogoMark';

/** The toy's body, in pixels. Its feet reach below that: the white shoes further than the all blue feet. */
const SIZE = 44;
const tallFor = (blue: boolean) => SIZE * (blue ? 1.01 : 1.11);
/** How close the pointer's tip gets to the toy's middle before it pushes. */
const REACH = 30;
/** How long the pointer rests on a block before the toy jumps over to it. */
const REST_MS = 300;
/** With the pointer moving about inside another block for this long, it goes there without waiting for a rest. */
const DWELL_MS = 380;
/** How often the block under a moving pointer is looked up. */
const PROBE_MS = 90;
/** Pushed off the end of its block, it jumps to a neighbour this close, if that is not a step down. */
const NEIGHBOUR_PX = 260;
const STEP_DOWN_PX = 40;
/** After the page stops scrolling for this long, it catches up with what is now in view. */
const SCROLL_SETTLE_MS = 160;
/** A resting pointer this far along the same block calls it over. */
const CALL_PX = 180;
/** It lands this far to the side of the pointer, so it is never under it. */
const BESIDE = 56;
/** Left on the window's bottom edge for this long, it climbs back onto a block. */
const CLIMB_AFTER_MS = 1500;
/** Blocks smaller than this are not worth standing on. */
const MIN_W = 160;
const MIN_H = 70;
/** Blocks this close to the top are under the site's bar, and not to be stood on. */
const UNDER_BAR = 84;
/** Sections where it stays away: work screens, a page with its own moving map, and forms. */
const AWAY = ['/admin', '/roadmap', '/join', '/login', '/forms', '/interest'];
/** How often the list of blocks is read again from the page. */
const SURVEY_MS = 500;
/** The pointer rushing about near it faster than this, for this long in all, makes it dizzy. */
const RUSH_SPEED = 2600;
const RUSH_FOR = 0.5;
const RUSH_NEAR_PX = 420;
/** Asleep it lies over on its side by this much, head on the pillow, and sinks this far to rest on the block. */
const NAP_TURN = 70;
/** A press that moves less than this, and is let go this soon, is a tap and not a throw. */
const TAP_PX = 6;
const TAP_MS = 350;

/**
 * A small toy of the site's mark that lives on the page and obeys gravity.
 * It stands on the top edge of a block. Bring the pointer up beside it and
 * it is pushed along; past the end of the block it jumps to the block next
 * door, and falls only when the way on is down. A block that shifts or goes
 * away under it (a card tilting as the pointer crosses it) does not drop it. Hit it fast and it flies, bouncing
 * off the window's sides. It can be picked up and thrown. It also keeps the
 * visitor company: bring the pointer to another block and it jumps over, and
 * when the page scrolls its block out of view it jumps to one that is in
 * view. Tap it and it hops. The button beside
 * the theme button changes its look and, on the third press, puts it to
 * sleep where it is until it is pressed again; the choice is remembered. It is left out on
 * touch screens, for reduced motion, and in the sections in AWAY.
 *
 * It has some character too. After jumping over to the pointer's block it
 * murmurs, as if saying it has arrived. Rush the pointer about beside it,
 * or send it spinning, and it is dizzy for a moment. Left alone until the
 * mark falls asleep, it lies down with its head on a pillow.
 *
 * `perches` is a CSS selector for the blocks it may stand on.
 */
export function EyeCompanion({
  perches = 'main .shadow-card, main .rounded-2xl.border, [data-eye-read]',
}: {
  perches?: string;
}) {
  const path = usePathname() ?? '/';
  const { mode } = usePetMode();
  const blue = mode === 'blue' || mode === 'sleep';
  const asleep = mode === 'sleep';
  /** Where it was when the switch was pressed, so a change of look does not send it back to the start. */
  const kept = useRef<{ path: string; x: number; y: number } | null>(null);
  const [able, setAble] = useState(false);
  const root = useRef<HTMLButtonElement>(null);
  const pose = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const touch = window.matchMedia('(hover: none)').matches;
    // Decided after mount, since the server cannot know the device.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAble(!calm && !touch);
  }, []);
  const away = AWAY.some((section) => path === section || path.startsWith(`${section}/`));
  const on = able && !away && mode !== 'off';

  useEffect(() => {
    if (!on) {
      kept.current = null; // back from a section it stays away from, it arrives afresh
      return;
    }
    const el = root.current;
    const body = pose.current;
    if (!el || !body) return;
    const TALL = tallFor(blue);
    const SHAPE = { half: SIZE / 2 + 5, tall: TALL };
    const NAP_SINK = TALL - SIZE * 1.1;

    const pet: Pet = { x: 120, y: -20, vx: 0, vy: 0, on: null, only: null };
    // How it is drawn, apart from where: its turn, its spin, and two springs for being squashed.
    const look = { angle: 0, spin: 0, flat: 0, flatV: 0, thin: 0, thinV: 0, nap: 0 };
    const pointer = { x: -999, y: -999, vx: 0, vy: 0, lastX: -999, lastY: -999, at: 0 };
    const held = { on: false, dx: 0, dy: 0, fromX: 0, fromY: 0, since: 0, moved: 0 };
    let shown = false;
    let letGo = false; // just released: the pointer is still on it, and must leave before it can push again
    let frame = 0;
    let last = 0;
    let still = 0;
    let rest = 0;
    let probed = 0;
    const hover = { id: 0, since: 0 }; // the block under the pointer, and since when
    let settle = 0;
    let onFloorSince = 0;
    let surveyed = 0;
    let blocks: Element[] = [];
    let aim: { left: number; right: number; scrollX: number } | null = null; // the block it is jumping to, as it was at take-off
    const ids = new Map<Element, number>();
    const homes = new Map<number, Element>();
    let nextId = 1;
    // Its character: murmuring, being dizzy, napping.
    let cameTo = 0; // the block it is on its way to because the pointer went there
    let rush = 0;
    let napping = false;
    const after = { mouth: 0, dizzy: 0 };

    const idOf = (node: Element) => {
      let id = ids.get(node);
      if (!id) {
        ids.set(node, (id = nextId++));
        homes.set(id, node);
      }
      return id;
    };
    const visible = (node: Element) =>
      node.isConnected &&
      (typeof node.checkVisibility === 'function'
        ? node.checkVisibility({ opacityProperty: true, visibilityProperty: true })
        : getComputedStyle(node).visibility === 'visible');
    /** A block wrapped in another of the same size counts once, as the outer one. */
    const outer = (node: Element): Element => {
      let at = node;
      for (;;) {
        const up = at.parentElement?.closest(perches);
        if (!up) return at;
        const a = at.getBoundingClientRect();
        const b = up.getBoundingClientRect();
        if (Math.abs(a.top - b.top) > 2 || Math.abs(a.left - b.left) > 2 || Math.abs(a.right - b.right) > 2) return at;
        at = up;
      }
    };
    /** A block drawn exactly over another (the two faces of a card that turns over) stands for that one. */
    const twins = new Map<Element, Element>();
    const same = (node: Element) => twins.get(outer(node)) ?? outer(node);
    const survey = (now: number) => {
      surveyed = now;
      twins.clear();
      const byBox = new Map<string, Element>();
      blocks = [];
      for (const node of document.querySelectorAll(perches)) {
        if (!visible(node) || outer(node) !== node) continue;
        const box = node.getBoundingClientRect();
        const key = `${Math.round(box.left)}|${Math.round(box.top)}|${Math.round(box.right)}`;
        const first = byBox.get(key);
        if (first) twins.set(node, first);
        else {
          byBox.set(key, node);
          blocks.push(node);
        }
      }
    };
    /** The blocks that can be stood on right now, as ledges in window pixels. */
    const ledges = (now: number): Ledge[] => {
      if (now - surveyed > SURVEY_MS) survey(now);
      const out: Ledge[] = [];
      for (const node of blocks) {
        const box = node.getBoundingClientRect();
        const id = idOf(node);
        if (id === pet.on) {
          // The block it stands on stays solid as it scrolls away, so it rides out with it. And while
          // it stands still, the block shifting or narrowing under it (a card tilting) does not drop it.
          const still = pet.vx === 0;
          out.push({ id, left: still ? Math.min(box.left + 14, pet.x) : box.left + 14, right: still ? Math.max(box.right - 14, pet.x) : box.right - 14, top: box.top });
          continue;
        }
        if (id === pet.only && aim) {
          // The block it is jumping to keeps the width it had when the jump began, so a card that
          // turns over or tilts while the pet is in the air is still there to land on.
          const moved = window.scrollX - aim.scrollX;
          out.push({ id, left: Math.min(box.left + 14, aim.left - moved), right: Math.max(box.right - 14, aim.right - moved), top: box.top });
          continue;
        }
        if (box.width < MIN_W || box.height < MIN_H) continue;
        if (box.top < UNDER_BAR || box.top > window.innerHeight - 24) continue;
        out.push({ id, left: box.left + 14, right: box.right - 14, top: box.top });
      }
      return out;
    };
    const inView = (l: Ledge) => l.top > UNDER_BAR && l.top < window.innerHeight - 60;

    const draw = () => {
      el.style.transform = `translate3d(${(pet.x - SIZE / 2).toFixed(1)}px, ${(pet.y - TALL).toFixed(1)}px, 0)`;
      const lean = pet.on !== null ? Math.max(-9, Math.min(9, pet.vx * 0.02)) : 0;
      const flat = Math.max(-0.3, Math.min(0.42, look.flat));
      const thin = Math.max(-0.3, Math.min(0.42, look.thin));
      // Squashed against the ground it spreads sideways and sinks; against a wall it narrows and stretches.
      body.style.transform =
        `translateY(${(flat * SIZE * 0.6 + look.nap * NAP_SINK).toFixed(1)}px) rotate(${(look.angle + lean + look.nap * NAP_TURN).toFixed(1)}deg) ` +
        `scale(${(1 + flat * 0.5 - thin).toFixed(3)}, ${(1 - flat + thin * 0.45).toFixed(3)})`;
      const air = pet.on === null;
      if (air !== ('air' in el.dataset)) {
        if (air) el.dataset.air = '';
        else delete el.dataset.air;
      }
      const walking = !air && Math.abs(pet.vx) > 45;
      if (walking !== ('walk' in el.dataset)) {
        if (walking) el.dataset.walk = '';
        else delete el.dataset.walk;
      }
    };

    /** Move its mouth for a while, as if saying something under its breath. */
    const murmur = (ms: number) => {
      el.dataset.talk = '';
      window.clearTimeout(after.mouth);
      after.mouth = window.setTimeout(() => delete el.dataset.talk, ms);
    };
    const dizzy = (ms: number) => {
      if ('dizzy' in el.dataset) return;
      el.dataset.dizzy = '';
      window.clearTimeout(after.dizzy);
      after.dizzy = window.setTimeout(() => delete el.dataset.dizzy, ms);
    };
    const spring = (value: 'flat' | 'thin', speed: 'flatV' | 'thinV', dt: number) => {
      look[speed] += (-520 * look[value] - 24 * look[speed]) * dt;
      look[value] += look[speed] * dt;
    };

    const tick = (now: number) => {
      frame = 0;
      const dt = Math.min(1 / 30, last ? (now - last) / 1000 : 1 / 60);
      last = now;
      const world = { width: document.documentElement.clientWidth, height: window.innerHeight, ledges: ledges(now) };

      if (held.on) {
        pet.on = null;
        pet.only = null;
        pet.x = Math.min(Math.max(pointer.x + held.dx, SHAPE.half), world.width - SHAPE.half);
        pet.y = Math.min(Math.max(pointer.y + held.dy, TALL), world.height);
        pet.vx = pet.vy = 0;
        look.angle += (Math.max(-28, Math.min(28, pointer.vx * 0.03)) - look.angle) * Math.min(1, dt * 12);
      } else {
        // The pointer is solid. Its speed is forgotten once it stops moving.
        if (now - pointer.at > 70) pointer.vx = pointer.vy = 0;
        const cy = pet.y - TALL / 2;
        const near = firstTouch(pointer.lastX, pointer.lastY, pointer.x, pointer.y, pet.x, cy, REACH);
        pointer.lastX = pointer.x;
        pointer.lastY = pointer.y;
        if (letGo) {
          if (Math.hypot(pointer.x - pet.x, pointer.y - cy) > REACH + 10) letGo = false;
        } else if (shown && !asleep) {
          const hit = shove(pet, { x: near.x, y: near.y, vx: pointer.vx, vy: pointer.vy }, SHAPE, REACH, dt);
          if (hit > 500) look.spin = Math.max(-900, Math.min(900, pet.vx * 0.5));
        }

        const was = pet.on;
        const happened = step(pet, world, SHAPE, dt);
        if (happened.fell) {
          // Nothing under it. It would sooner jump than drop: to the block next door if it was pushed off
          // the end, or to the block the pointer is on (else the nearest) if its own block went away.
          const dir = Math.sign(pet.vx);
          const options = world.ledges.filter((l) => l.id !== was && inView(l));
          let next: Ledge | undefined;
          let x = pet.x;
          if (Math.abs(pet.vx) > 30) {
            next = options
              .filter((l) => l.top <= pet.y + STEP_DOWN_PX)
              .filter((l) => (dir > 0 ? l.left > pet.x - 12 && l.left - pet.x < NEIGHBOUR_PX : l.right < pet.x + 12 && pet.x - l.right < NEIGHBOUR_PX))
              .sort((a, b) => Math.abs(a.top - pet.y) - Math.abs(b.top - pet.y))[0];
            if (next) x = dir > 0 ? Math.min(next.left + 34, next.right) : Math.max(next.right - 34, next.left);
          } else {
            const far = (l: Ledge) => Math.abs(l.top - pet.y) + Math.max(0, l.left - pet.x, pet.x - l.right);
            next = options.find((l) => l.id === hover.id) ?? options.sort((a, b) => far(a) - far(b))[0];
            if (next) x = Math.min(Math.max(pet.x, next.left + 20), next.right - 20);
          }
          if (next) leap(next, x);
        }
        if (happened.landed) {
          if (Math.abs(look.spin) > 520) dizzy(1800); // it came down spinning
          if (pet.on !== null && pet.on === cameTo) {
            cameTo = 0;
            murmur(1200); // "here I am"
          }
          look.flatV += Math.min(9, happened.landed / 160);
          look.spin *= 0.4;
        }
        if (happened.wall) {
          look.thinV += Math.min(9, happened.wall / 170);
          look.spin = -look.spin * 0.6;
        }
        if (happened.ceiling) look.flatV += Math.min(6, happened.ceiling / 220);
        if (pet.on === FLOOR && was !== FLOOR) onFloorSince = now;

        if (pet.on === null) look.angle += look.spin * dt;
        else {
          // On its feet again: turn the short way round to upright.
          look.spin = 0;
          const upright = Math.round(look.angle / 360) * 360;
          look.angle += (upright - look.angle) * Math.min(1, dt * 14);
          if (Math.abs(upright - look.angle) < 0.3) look.angle = 0;
        }

        // Down on the window's edge with nobody playing: climb back up onto the page.
        if (pet.on === FLOOR && pet.vx === 0 && !napping && !asleep && now - onFloorSince > CLIMB_AFTER_MS) {
          const away = Math.hypot(pointer.x - pet.x, pointer.y - cy) > 160;
          const aim = world.height * 0.4;
          const target = world.ledges
            .filter((l) => l.top < world.height - 90)
            .sort((a, b) => Math.abs(a.top - aim) + Math.abs((a.left + a.right) / 2 - pet.x) * 0.3 - (Math.abs(b.top - aim) + Math.abs((b.left + b.right) / 2 - pet.x) * 0.3))[0];
          if (away && target) leap(target, Math.min(Math.max(pet.x, target.left + 40), target.right - 40));
          else onFloorSince = now;
        }
      }
      spring('flat', 'flatV', dt);
      spring('thin', 'thinV', dt);
      // Asleep on its feet somewhere solid, it lies down; anything else gets it up.
      const lying = napping && pet.on !== null && !held.on ? 1 : 0;
      look.nap += (lying - look.nap) * Math.min(1, dt * 5);
      if (Math.abs(lying - look.nap) < 0.004) look.nap = lying;
      draw();

      const quiet =
        !held.on &&
        pet.on !== null &&
        pet.vx === 0 &&
        look.angle === 0 &&
        (look.nap === 0 || look.nap === 1) &&
        Math.abs(look.flat) + Math.abs(look.thin) < 0.004 &&
        Math.abs(look.flatV) + Math.abs(look.thinV) < 0.05;
      still = quiet ? still + 1 : 0;
      // At rest on a block there is nothing to work out: stop until something moves.
      // On the window's edge it keeps going only while there is a block to climb back to.
      if (still < 20 || (pet.on === FLOOR && !asleep && !napping && world.ledges.length > 0)) wake();
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const rouse = () => {
      if (!shown) return; // nothing moves before it has arrived
      still = 0;
      if (!frame) {
        last = 0;
        pointer.lastX = pointer.x; // no path to sweep along from before it stopped
        pointer.lastY = pointer.y;
      }
      wake();
    };

    /** Jump from where it stands onto a ledge, coming down at `x`. */
    const leap = (target: Ledge, x: number) => {
      // From a block that has scrolled out of view, it comes in from the window's edge.
      pet.y = Math.min(Math.max(pet.y, UNDER_BAR), window.innerHeight);
      // Up or across, a proper jump; down, a short hop off the edge and a drop. Never so high that it
      // would hit the top of the window and come down short.
      const room = Math.min(pet.y, target.top) - TALL - 4;
      const go = jumpTo(pet, x, target.top, Math.max(8, Math.min(target.top > pet.y + STEP_DOWN_PX ? 26 : 70, room)));
      aim = { left: target.left, right: target.right, scrollX: window.scrollX };
      pet.vx = go.vx;
      pet.vy = go.vy;
      pet.on = null;
      pet.only = target.id;
      look.flatV -= 3; // a stretch as it pushes off
      rouse();
    };

    const onMove = (e: PointerEvent) => {
      const now = performance.now();
      const dt = Math.max(0.004, (now - pointer.at) / 1000);
      if (now - pointer.at < 120) {
        pointer.vx = pointer.vx * 0.4 + ((e.clientX - pointer.x) / dt) * 0.6;
        pointer.vy = pointer.vy * 0.4 + ((e.clientY - pointer.y) / dt) * 0.6;
      } else {
        pointer.lastX = e.clientX;
        pointer.lastY = e.clientY;
      }
      // How fast it is going right now, whichever way: a shake keeps turning back, which the speed above averages away.
      const pace = now - pointer.at < 120 ? Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) / dt : 0;
      if (held.on) held.moved += Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y);
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.at = now;
      const apart = Math.hypot(pointer.x - pet.x, pointer.y - (pet.y - TALL / 2));
      if (held.on || apart < 240) rouse();
      // Rushing about beside it adds up; going gently lets it settle.
      const step_ = Math.min(dt, 0.05);
      if (!held.on && apart < RUSH_NEAR_PX && pace > RUSH_SPEED) rush += step_;
      else rush = Math.max(0, rush - step_ * 1.2);
      if (rush > RUSH_FOR && !asleep) {
        rush = 0;
        dizzy(2200);
      }

      window.clearTimeout(rest);
      if (held.on) return;
      if (now - probed > PROBE_MS) probe(now);
      // Going about inside another block for a while is enough; it need not wait for the pointer to stop.
      if (hover.id && hover.id !== pet.on && now - hover.since > DWELL_MS && Math.hypot(pointer.vx, pointer.vy) < 1200) come();
      // Where it came to rest may not have been looked up yet, so look again before going.
      rest = window.setTimeout(() => {
        probe(performance.now());
        come();
      }, REST_MS);
    };
    /** Note which block is under the pointer. */
    const probe = (now: number) => {
      probed = now;
      const under = document.elementFromPoint(pointer.x, pointer.y);
      const block = under && !el.contains(under) ? under.closest(perches) : null;
      const id = block ? idOf(same(block)) : 0;
      if (id !== hover.id) {
        hover.id = id;
        hover.since = now;
      }
    };
    /** Go to the block the pointer is on, landing beside the pointer. */
    const come = () => {
      if (asleep || held.on || !shown || pet.on === null || !hover.id) return;
      const target = ledges(performance.now()).find((l) => l.id === hover.id);
      if (!target || target.top > window.innerHeight - 24) return;
      if (target.id === pet.on && Math.abs(pointer.x - pet.x) <= CALL_PX) return;
      const wanted = pointer.x + (pointer.x + BESIDE > target.right ? -BESIDE : BESIDE);
      cameTo = target.id;
      leap(target, Math.min(Math.max(wanted, target.left), target.right));
    };

    /** After a scroll: if its block has left the view, jump to the one nearest the upper part of the window. */
    const catchUp = () => {
      if (asleep || held.on || !shown || pet.only !== null) return;
      const all = ledges(performance.now());
      const mine = all.find((l) => l.id === pet.on);
      if (mine && inView(mine)) return;
      const aim = window.innerHeight * 0.35;
      const next = all.filter(inView).sort((a, b) => Math.abs(a.top - aim) - Math.abs(b.top - aim))[0];
      if (next) leap(next, Math.min(next.left + 50, next.right));
    };
    const onScroll = () => {
      rouse();
      window.clearTimeout(settle);
      settle = window.setTimeout(catchUp, SCROLL_SETTLE_MS);
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || asleep) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      pointer.x = pointer.lastX = e.clientX;
      pointer.y = pointer.lastY = e.clientY;
      pointer.vx = pointer.vy = 0;
      pointer.at = performance.now();
      Object.assign(held, { on: true, dx: pet.x - e.clientX, dy: pet.y - e.clientY, since: performance.now(), moved: 0 });
      el.dataset.held = '';
      rouse();
    };
    const onUp = (e: PointerEvent) => {
      if (!held.on) return;
      held.on = false;
      delete el.dataset.held;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      const now = performance.now();
      const tap = held.moved < TAP_PX && now - held.since < TAP_MS;
      if (now - pointer.at > 70) pointer.vx = pointer.vy = 0;
      pet.vx = tap ? 0 : pointer.vx;
      pet.vy = tap ? -640 : pointer.vy;
      look.spin = tap ? 0 : Math.max(-900, Math.min(900, pet.vx * 0.5));
      letGo = true;
      rouse();
    };
    /** From the keyboard (Enter or Space) there is nothing to throw, so it hops. */
    const onClick = (e: MouseEvent) => {
      if (e.detail !== 0 || pet.on === null || asleep) return;
      pet.vy = -640;
      pet.on = null;
      rouse();
    };

    // It arrives by dropping in from under the site's bar onto the first block in view; after a press
    // of its switch, it simply carries on from where it was.
    const back = kept.current && kept.current.path === path ? kept.current : null;
    kept.current = null;
    if (!back) el.style.opacity = '0'; // on a new page it is out of sight until it drops in
    const arrive = window.setTimeout(
      () => {
        const width = document.documentElement.clientWidth;
        const first = ledges(performance.now()).sort((a, b) => a.top - b.top)[0];
        if (back) {
          pet.x = back.x;
          pet.y = back.y - 1;
        } else {
          pet.x = first ? Math.min(first.left + 70, first.right) : Math.min(140, width / 2);
          pet.y = 70;
          pet.only = first ? first.id : null;
          aim = first ? { left: first.left, right: first.right, scrollX: window.scrollX } : null;
        }
        pet.on = null;
        pet.vx = pet.vy = 0;
        shown = true;
        el.style.opacity = '1';
        rouse();
      },
      back ? 0 : 600,
    );
    // The mark inside decides when it is asleep (nothing has happened for a while); the toy then lies down.
    const mark = el.querySelector<HTMLElement>('.logo-mark');
    const sleepWatch = new MutationObserver(() => {
      const asleep = mark?.dataset.sleep === 'asleep';
      if (asleep === napping) return;
      napping = asleep;
      if (asleep) el.dataset.nap = '';
      else delete el.dataset.nap;
      rouse();
    });
    if (mark) sleepWatch.observe(mark, { attributes: true, attributeFilter: ['data-sleep'] });
    // Put to sleep by its switch, the mark is asleep before this starts watching.
    if (mark?.dataset.sleep === 'asleep') {
      napping = true;
      el.dataset.nap = '';
    }
    // A block can move or close under it without the pointer or the page moving.
    const check = window.setInterval(rouse, 700);

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', rouse);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('click', onClick);
    return () => {
      if (shown) kept.current = { path, x: pet.x, y: pet.y };
      delete el.dataset.nap;
      delete el.dataset.talk;
      delete el.dataset.dizzy;
      window.clearTimeout(arrive);
      window.clearInterval(check);
      sleepWatch.disconnect();
      Object.values(after).forEach((t) => window.clearTimeout(t));
      window.clearTimeout(rest);
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('scroll', onScroll);
      window.clearTimeout(settle);
      window.removeEventListener('resize', rouse);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('click', onClick);
    };
  }, [on, perches, path, blue, asleep]);

  if (!on) return null;
  return createPortal(
    <>
      <button
        ref={root}
        type="button"
        className="eye-companion"
        style={{ opacity: 0, ['--feet' as string]: `${tallFor(blue)}px` }}
        aria-label={asleep ? "The tracker's toy, asleep. The eye button at the top wakes it." : "The tracker's toy. Push it, or pick it up and throw it."}
        title={asleep ? 'Asleep. The eye button at the top wakes me.' : 'Push me, or pick me up and throw me'}
      >
        <span className="eye-companion-pillow" aria-hidden="true" />
        <span ref={pose} className="eye-companion-pose">
          <LogoMark pet asleep={asleep} far={260} tilt={16} className="logo-mark-mid h-11 w-11" label="" />
        </span>
        <span className="eye-companion-stars" aria-hidden="true">
          <i>✦</i>
          <i>✦</i>
          <i>✦</i>
        </span>
        <span className="eye-companion-zz" aria-hidden="true">
          <i>z</i>
          <i>z</i>
          <i>z</i>
        </span>
      </button>
    </>,
    document.body,
  );
}

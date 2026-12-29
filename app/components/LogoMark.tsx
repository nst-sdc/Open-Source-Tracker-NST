'use client';

import { useEffect, useId, useRef } from 'react';

// The tile with the lens cut out of it; the same outline as app/icon.svg.
const TILE =
  'M 34 10 H 66 A 24 24 0 0 1 90 34 V 66 A 24 24 0 0 1 66 90 H 34 A 24 24 0 0 1 10 66 V 34 A 24 24 0 0 1 34 10 Z M 58 40 m -19 0 a 19 19 0 1 0 38 0 a 19 19 0 1 0 -38 0';
const TILE_SOLID =
  'M 34 10 H 66 A 24 24 0 0 1 90 34 V 66 A 24 24 0 0 1 66 90 H 34 A 24 24 0 0 1 10 66 V 34 A 24 24 0 0 1 34 10 Z';
const EYE = { x: 58, y: 40, r: 19 };
/** How far the pupil travels from the lens centre, in the 100-unit drawing. */
const REACH = 9;
/** The least pointer distance, in pixels, at which the pupil reaches the rim and the tile tilts fully. */
const FAR = 220;
/** Left to itself the mark responds over this share of the window, so one in a corner still has range. */
const FAR_OF_WINDOW = 0.6;
/** Closer than this, in pixels, the pupil starts to widen. */
const NEAR = 90;
const WIDEST = 1.3;
const BLINK_MS = 190;
/** With nothing happening for this long the eye gets drowsy, then falls asleep. */
const DROWSY_AFTER_MS = 30_000;
const ASLEEP_AFTER_MS = 5_000;
/** Anything on the page marked with this is something to read; while one is showing, the eye reads it. */
const READ_SELECTOR = '[data-eye-read]';
const READ_LINE_MS = 1500;
const READ_LINE_PX = 22;
/** How often the eye checks for something to read or watch, and steps its gaze along it. */
const ATTEND_MS = 120;
/** With the pointer still for this long, an eye that was given something to watch goes back to it. */
const WATCH_AFTER_MS = 1400;

let ruler: CanvasRenderingContext2D | null = null;
const TYPED = new Set(['text', 'search', 'email', 'url', 'tel', 'number', '']);

/** The text box being typed in, if there is one. Passwords are never looked at. */
export function typingField(): HTMLInputElement | HTMLTextAreaElement | null {
  const active = document.activeElement;
  if (active instanceof HTMLTextAreaElement) return active;
  if (active instanceof HTMLInputElement && TYPED.has(active.getAttribute('type') ?? '')) return active;
  return null;
}

/** Where the typing is happening in a text box: the end of what is before the caret, in window pixels. */
export function typingPoint(field: HTMLInputElement | HTMLTextAreaElement): { x: number; y: number } {
  const box = field.getBoundingClientRect();
  const style = getComputedStyle(field);
  const left = parseFloat(style.paddingLeft) || 0;
  const right = parseFloat(style.paddingRight) || 0;
  if (field instanceof HTMLTextAreaElement) return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  ruler ??= document.createElement('canvas').getContext('2d');
  let width = 0;
  if (ruler) {
    ruler.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    let end = field.value.length;
    try {
      end = field.selectionEnd ?? end;
    } catch {
      /* number and email boxes do not report a caret */
    }
    width = ruler.measureText(field.value.slice(0, end)).width;
  }
  const x = Math.min(Math.max(left + width - field.scrollLeft, left), box.width - right);
  return { x: box.left + x, y: box.top + box.height / 2 };
}

function showing(node: Element): boolean {
  const box = node.getBoundingClientRect();
  if (box.width < 8 || box.height < 8) return false;
  const style = getComputedStyle(node);
  return style.visibility === 'visible' && style.opacity !== '0';
}

/**
 * The site's mark, alive: the pupil follows the pointer and widens as it comes
 * close, the tile leans towards it in 3D, the eye blinks now and then (and
 * winks when pressed), and it dozes off when nothing moves. On a touch screen,
 * with no pointer to follow, it glances around by itself. While something
 * marked `data-eye-read` is showing (an opened deadline card), it reads that,
 * line by line; while someone types in a text box, it watches the words
 * appear; given `watch`, it returns to that element whenever the pointer
 * rests. With reduced motion it is the plain, still mark.
 */
export function LogoMark({
  className = 'w-9 h-9',
  label = 'Opensource Tracker',
  far,
  tilt = 22,
  watch,
  idle,
}: {
  className?: string;
  label?: string;
  /** Pointer distance, in pixels, at which it is turned fully. Default: most of the window. */
  far?: number;
  /** The furthest the tile leans, in degrees. */
  tilt?: number;
  /** A CSS selector for what this eye keeps watching while the pointer rests. */
  watch?: string;
  /** What it does by itself while the pointer rests: glance about (nothing found), or sweep side to side (searching). */
  idle?: 'glance' | 'scan';
}) {
  const root = useRef<HTMLSpanElement>(null);
  const clip = useId();

  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timers = { open: 0, blink: 0, drowsy: 0, asleep: 0, glance: 0, home: 0 };
    let attend = 0;
    let movedAt = 0;
    let reading: Element | null = null;
    let readingSince = 0;
    const clearAll = () => Object.values(timers).forEach((t) => window.clearTimeout(t));

    /** Turn the eye and the tile towards a point `dx, dy` pixels from the lens. */
    const look = (dx: number, dy: number) => {
      const full = far ?? Math.max(FAR, Math.max(window.innerWidth, window.innerHeight) * FAR_OF_WINDOW);
      const dist = Math.hypot(dx, dy) || 1;
      // Eased, so the eye already moves a good way for a pointer that is still close.
      const pull = Math.min(1, dist / full) ** 0.7;
      const near = Math.max(0, 1 - dist / NEAR);
      el.style.setProperty('--look-x', ((dx / dist) * pull * REACH).toFixed(2));
      el.style.setProperty('--look-y', ((dy / dist) * pull * REACH).toFixed(2));
      el.style.setProperty('--tilt-y', `${((dx / dist) * pull * tilt).toFixed(1)}deg`);
      el.style.setProperty('--tilt-x', `${((-dy / dist) * pull * tilt).toFixed(1)}deg`);
      el.style.setProperty('--wide', (1 + near * (WIDEST - 1)).toFixed(2));
    };

    const blink = () => {
      el.dataset.blink = '';
      window.clearTimeout(timers.open);
      timers.open = window.setTimeout(() => delete el.dataset.blink, BLINK_MS);
    };
    const scheduleBlink = () => {
      timers.blink = window.setTimeout(
        () => {
          if (!document.hidden && !el.dataset.sleep) blink();
          scheduleBlink();
        },
        2600 + Math.random() * 4200,
      );
    };

    /** Anything the visitor does keeps the eye awake; it wakes with two quick blinks. */
    const stir = () => {
      if (el.dataset.sleep) {
        const wasAsleep = el.dataset.sleep === 'asleep';
        delete el.dataset.sleep;
        if (wasAsleep) {
          blink();
          window.setTimeout(blink, BLINK_MS + 140);
        }
      }
      window.clearTimeout(timers.drowsy);
      window.clearTimeout(timers.asleep);
      timers.drowsy = window.setTimeout(() => {
        el.dataset.sleep = 'drowsy';
        look(0, 120); // nod forward, eye drooping
        timers.asleep = window.setTimeout(() => (el.dataset.sleep = 'asleep'), ASLEEP_AFTER_MS);
      }, DROWSY_AFTER_MS);
    };

    let frame = 0;
    let px = 0;
    let py = 0;
    const follow = () => {
      frame = 0;
      const box = el.getBoundingClientRect();
      look(px - (box.left + (box.width * EYE.x) / 100), py - (box.top + (box.height * EYE.y) / 100));
    };
    const onMove = (e: PointerEvent) => {
      px = e.clientX;
      py = e.clientY;
      movedAt = performance.now();
      stir();
      if (!reading && !typingField() && !frame) frame = requestAnimationFrame(follow);
    };
    const lookAt = (x: number, y: number) => {
      const box = el.getBoundingClientRect();
      look(x - (box.left + (box.width * EYE.x) / 100), y - (box.top + (box.height * EYE.y) / 100));
    };
    /** Read what is open, a line at a time; failing that, watch what this eye was told to watch. */
    const attendTo = () => {
      const now = performance.now();
      const open = Array.from(document.querySelectorAll(READ_SELECTOR)).find(showing) ?? null;
      if (open !== reading) {
        reading = open;
        readingSince = now;
        if (open) el.dataset.reading = '';
        else {
          delete el.dataset.reading;
          if (movedAt) follow();
        }
      }
      if (reading) {
        const box = reading.getBoundingClientRect();
        const lines = Math.max(1, Math.floor((box.height - READ_LINE_PX) / READ_LINE_PX));
        const spent = now - readingSince;
        const along = (spent % READ_LINE_MS) / READ_LINE_MS;
        const line = Math.floor(spent / READ_LINE_MS) % lines;
        lookAt(box.left + box.width * (0.08 + 0.84 * along), box.top + READ_LINE_PX * (line + 0.5));
        stir();
        return;
      }
      const field = typingField();
      if (field) {
        const at = typingPoint(field);
        lookAt(at.x, at.y);
        el.dataset.typing = '';
        stir();
        return;
      }
      delete el.dataset.typing;
      if (idle === 'scan' && now - movedAt > WATCH_AFTER_MS) {
        look(Math.sin(now / 650) * 300, 40);
        stir();
        return;
      }
      if (watch && !el.dataset.sleep && now - movedAt > WATCH_AFTER_MS) {
        const target = document.querySelector(watch);
        if (target && showing(target)) {
          const box = target.getBoundingClientRect();
          lookAt(box.left + box.width / 2, box.top + box.height / 2);
        }
      }
    };

    // No pointer to follow on a touch screen: glance somewhere, then look ahead again.
    const touchOnly = window.matchMedia('(hover: none)').matches;
    const scheduleGlance = () => {
      timers.glance = window.setTimeout(
        () => {
          if (!document.hidden && !el.dataset.sleep && !reading && performance.now() - movedAt > WATCH_AFTER_MS) {
            const angle = Math.random() * Math.PI * 2;
            look(Math.cos(angle) * FAR, Math.sin(angle) * FAR * 0.6);
            timers.home = window.setTimeout(() => look(0, 0), 900 + Math.random() * 700);
          }
          scheduleGlance();
        },
        2800 + Math.random() * 3200,
      );
    };

    const press = () => {
      stir();
      blink();
    };
    scheduleBlink();
    stir();
    if ((touchOnly && !watch && idle !== 'scan') || idle === 'glance') scheduleGlance();
    attend = window.setInterval(attendTo, ATTEND_MS);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('keydown', stir, { passive: true });
    window.addEventListener('scroll', stir, { passive: true });
    window.addEventListener('touchstart', stir, { passive: true });
    el.addEventListener('pointerdown', press);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('keydown', stir);
      window.removeEventListener('scroll', stir);
      window.removeEventListener('touchstart', stir);
      el.removeEventListener('pointerdown', press);
      cancelAnimationFrame(frame);
      window.clearInterval(attend);
      clearAll();
    };
  }, [far, tilt, watch, idle]);

  return (
    <span ref={root} className={`logo-mark text-brand-500 flex-shrink-0 ${className}`} role="img" aria-label={label}>
      <span className="logo-mark-body">
        <span className="logo-mark-turn">
          {/* The tile's thickness: darker copies stacked behind the face. */}
          {[4, 3, 2, 1].map((depth) => (
            <svg
              key={depth}
              className="logo-mark-side"
              viewBox="0 0 100 100"
              aria-hidden="true"
              style={{ transform: `translateZ(calc(var(--thick) * ${-depth}))` }}
            >
              <path fill="currentColor" d={TILE_SOLID} />
            </svg>
          ))}
          <svg className="logo-mark-face" viewBox="0 0 100 100" aria-hidden="true">
            <clipPath id={clip}>
              <circle cx={EYE.x} cy={EYE.y} r={EYE.r} />
            </clipPath>
            {/* The white of the eye, so the lens still reads over the darker sides. */}
            <circle className="logo-mark-white" cx={EYE.x} cy={EYE.y} r={EYE.r} />
            <path fill="currentColor" fillRule="evenodd" d={TILE} />
            <g clipPath={`url(#${clip})`}>
              <g className="logo-mark-gaze">
                <circle className="logo-mark-pupil" cx={EYE.x} cy={EYE.y} r="7" fill="currentColor" />
              </g>
              <rect
                className="logo-mark-lid"
                x={EYE.x - EYE.r}
                y={EYE.y - EYE.r}
                width={EYE.r * 2}
                height={EYE.r * 2}
                fill="currentColor"
              />
            </g>
          </svg>
        </span>
      </span>
    </span>
  );
}

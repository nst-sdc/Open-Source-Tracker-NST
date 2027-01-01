'use client';

import { useEffect, useId, useRef } from 'react';
import { usePetMode } from './FollowToggle';

// The tile's outline; the same as app/icon.svg.
const TILE_SOLID =
  'M 34 10 H 66 A 24 24 0 0 1 90 34 V 66 A 24 24 0 0 1 66 90 H 34 A 24 24 0 0 1 10 66 V 34 A 24 24 0 0 1 34 10 Z';
const EYE = { x: 58, y: 40, r: 19 };
/** The slab's edge, from just behind the face to the back. */
const SIDE = ['#0050c6', '#0047b2', '#003e9e', '#00358a'];
/** The same edge along the white lower half. */
const SIDE_WHITE = ['#cbd8ee', '#bccbe5', '#adbedb', '#9eb1d2'];
/** Where blue meets white: a line that sags a little in the middle, like a waistband. */
const BELLY = 'M 8 62 Q 50 72 92 60 V 92 H 8 Z';
const SEAM = 'M 8 62 Q 50 72 92 60';
/** The height the slab's edge changes colour at, as a share of the drawing. */
const SEAM_AT = 0.64;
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
 * The site's mark, alive, drawn as a glossy toy with a small mouth, blue above and white below or
 * (the visitor's choice, see FollowToggle) blue all over: the pupil follows the pointer and widens as it comes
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
  pet = false,
  asleep = false,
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
  /** The whole creature: arms with white mittens, legs with white shoes, and the shadow it stands on. Without it, the mark alone. */
  pet?: boolean;
  /** Fast asleep, and staying so whatever the visitor does. */
  asleep?: boolean;
}) {
  const root = useRef<HTMLSpanElement>(null);
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  // The visitor's choice of look: blue above and white below, or blue all over.
  const look = usePetMode().mode;
  const blue = look === 'blue' || look === 'sleep';

  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (asleep) {
      el.dataset.sleep = 'asleep';
      return () => {
        delete el.dataset.sleep;
      };
    }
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
  }, [far, tilt, watch, idle, asleep]);

  const u = (name: string) => `url(#${id}-${name})`;
  return (
    <span ref={root} className={`logo-mark flex-shrink-0 ${className}`} role="img" aria-label={label} data-pet={pet ? '' : undefined} data-look={blue ? 'blue' : 'duo'}>
      {pet && (
        <svg className="logo-mark-feet" viewBox="0 0 100 100" aria-hidden="true">
          <defs>
            <radialGradient id={`${id}-ground`}>
              <stop offset="0" stopColor="#0a2a66" stopOpacity="0.34" />
              <stop offset="0.6" stopColor="#0a2a66" stopOpacity="0.12" />
              <stop offset="1" stopColor="#0a2a66" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${id}-foot`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#00348c" />
              <stop offset="0.34" stopColor="#0a5cd8" />
              <stop offset="0.6" stopColor="#2384fd" />
              <stop offset="1" stopColor="#0048b8" />
            </linearGradient>
            <linearGradient id={`${id}-leg`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#0a55cc" />
              <stop offset="0.45" stopColor="#2384fd" />
              <stop offset="1" stopColor="#0046b4" />
            </linearGradient>
            <radialGradient id={`${id}-shoe`} cx="0.4" cy="0.2" r="0.95">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="0.6" stopColor="#eef3fb" />
              <stop offset="1" stopColor="#b9c8e2" />
            </radialGradient>
          </defs>
          {blue ? (
            <>
              <ellipse className="logo-mark-ground" cx="50" cy="100.5" rx="38" ry="5.5" fill={u('ground')} />
              <ellipse className="logo-mark-foot logo-mark-foot-l" cx="34" cy="92" rx="12" ry="8" fill={u('foot')} />
              <ellipse className="logo-mark-foot logo-mark-foot-r" cx="66" cy="92" rx="12" ry="8" fill={u('foot')} />
            </>
          ) : (
            <>
              <ellipse className="logo-mark-ground" cx="50" cy="110.5" rx="38" ry="5.5" fill={u('ground')} />
              <g className="logo-mark-foot logo-mark-foot-l">
                <rect x="27.5" y="80" width="11" height="24" rx="5.5" fill={u('leg')} />
                <ellipse cx="30.5" cy="104" rx="11.5" ry="6.8" fill={u('shoe')} stroke="#94a9cc" strokeWidth="0.5" />
              </g>
              <g className="logo-mark-foot logo-mark-foot-r">
                <rect x="61.5" y="80" width="11" height="24" rx="5.5" fill={u('leg')} />
                <ellipse cx="69.5" cy="104" rx="11.5" ry="6.8" fill={u('shoe')} stroke="#94a9cc" strokeWidth="0.5" />
              </g>
            </>
          )}
        </svg>
      )}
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
              <defs>
                <linearGradient id={`${id}-side${depth}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset={SEAM_AT} stopColor={SIDE[depth - 1]} />
                  <stop offset={SEAM_AT} stopColor={SIDE_WHITE[depth - 1]} />
                </linearGradient>
              </defs>
              <path fill={blue ? SIDE[depth - 1] : u(`side${depth}`)} d={TILE_SOLID} />
            </svg>
          ))}
          {pet && (
            <svg className="logo-mark-arms" viewBox="0 0 100 100" aria-hidden="true">
              <defs>
                <linearGradient id={`${id}-arm`} gradientUnits="userSpaceOnUse" x1="0" y1="54" x2="0" y2="74">
                  <stop offset="0" stopColor="#0a55cc" />
                  <stop offset="1" stopColor="#2384fd" />
                </linearGradient>
                <radialGradient id={`${id}-armb`} cx="0.4" cy="0.25" r="0.9">
                  <stop offset="0" stopColor="#4aa0ff" />
                  <stop offset="0.55" stopColor="#0a68ea" />
                  <stop offset="1" stopColor="#0041a6" />
                </radialGradient>
                <radialGradient id={`${id}-mitt`} cx="0.38" cy="0.28" r="0.9">
                  <stop offset="0" stopColor="#ffffff" />
                  <stop offset="0.6" stopColor="#eef3fb" />
                  <stop offset="1" stopColor="#b9c8e2" />
                </radialGradient>
              </defs>
              {blue ? (
                <>
                  <g className="logo-mark-arm logo-mark-arm-l">
                    <ellipse cx="8" cy="62" rx="6.4" ry="10.5" transform="rotate(16 8 62)" fill={u('armb')} />
                  </g>
                  <g className="logo-mark-arm logo-mark-arm-r">
                    <ellipse cx="92" cy="62" rx="6.4" ry="10.5" transform="rotate(-16 92 62)" fill={u('armb')} />
                  </g>
                </>
              ) : (
                <>
                  <g className="logo-mark-arm logo-mark-arm-l">
                    <path d="M 12 58 L 4 69" stroke={u('arm')} strokeWidth="8" strokeLinecap="round" fill="none" />
                    <circle cx="1.5" cy="73" r="7.4" fill={u('mitt')} stroke="#94a9cc" strokeWidth="0.5" />
                    <circle cx="7.6" cy="69.4" r="3" fill={u('mitt')} stroke="#94a9cc" strokeWidth="0.4" />
                  </g>
                  <g className="logo-mark-arm logo-mark-arm-r">
                    <path d="M 88 58 L 96 69" stroke={u('arm')} strokeWidth="8" strokeLinecap="round" fill="none" />
                    <circle cx="98.5" cy="73" r="7.4" fill={u('mitt')} stroke="#94a9cc" strokeWidth="0.5" />
                    <circle cx="92.4" cy="69.4" r="3" fill={u('mitt')} stroke="#94a9cc" strokeWidth="0.4" />
                  </g>
                </>
              )}
            </svg>
          )}
          <svg className="logo-mark-face" viewBox="0 0 100 100" aria-hidden="true">
            <defs>
              <linearGradient id={`${id}-body`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#4fa3ff" />
                <stop offset="0.45" stopColor="#1079fb" />
                <stop offset="1" stopColor="#0a62e4" />
              </linearGradient>
              <radialGradient id={`${id}-shade`} cx="0.4" cy="0.32" r="0.82">
                <stop offset="0.5" stopColor="#002f8c" stopOpacity="0" />
                <stop offset="0.8" stopColor="#002f8c" stopOpacity="0.26" />
                <stop offset="1" stopColor="#00246e" stopOpacity="0.62" />
              </radialGradient>
              <linearGradient id={`${id}-belly`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#ffffff" />
                <stop offset="0.55" stopColor="#f3f7fd" />
                <stop offset="1" stopColor="#cfdbee" />
              </linearGradient>
              <radialGradient id={`${id}-bellyshade`} cx="0.38" cy="0.3" r="0.85">
                <stop offset="0.55" stopColor="#5f7fb5" stopOpacity="0" />
                <stop offset="1" stopColor="#5f7fb5" stopOpacity="0.42" />
              </radialGradient>
              <radialGradient id={`${id}-gloss`}>
                <stop offset="0" stopColor="#fff" stopOpacity="0.62" />
                <stop offset="0.4" stopColor="#fff" stopOpacity="0.3" />
                <stop offset="1" stopColor="#fff" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
                <stop offset="0.3" stopColor="#fff" stopOpacity="0" />
                <stop offset="0.82" stopColor="#7dbcff" stopOpacity="0" />
                <stop offset="1" stopColor="#7dbcff" stopOpacity="0.45" />
              </linearGradient>
              <linearGradient id={`${id}-socket`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#003a9c" />
                <stop offset="0.6" stopColor="#0a63e0" />
                <stop offset="1" stopColor="#6db4ff" />
              </linearGradient>
              <radialGradient id={`${id}-ball`} cx="0.4" cy="0.34" r="0.78">
                <stop offset="0" stopColor="#ffffff" />
                <stop offset="0.62" stopColor="#f4f8ff" />
                <stop offset="1" stopColor="#c6d8f5" />
              </radialGradient>
              <linearGradient id={`${id}-brow`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#1b4fa8" stopOpacity="0.3" />
                <stop offset="0.42" stopColor="#1b4fa8" stopOpacity="0" />
              </linearGradient>
              <radialGradient id={`${id}-iris`} cx="0.38" cy="0.3" r="0.8">
                <stop offset="0" stopColor="#58a9ff" />
                <stop offset="0.55" stopColor="#0b6cf0" />
                <stop offset="1" stopColor="#003f9f" />
              </radialGradient>
              <linearGradient id={`${id}-lid`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#3d97ff" />
                <stop offset="0.85" stopColor="#0d72f3" />
                <stop offset="1" stopColor="#0050c8" />
              </linearGradient>
              <clipPath id={`${id}-tile`}>
                <path d={TILE_SOLID} />
              </clipPath>
              <clipPath id={`${id}-eye`}>
                <circle cx={EYE.x} cy={EYE.y} r={EYE.r} />
              </clipPath>
            </defs>
            {/* The body: lit from above, rounding away into shadow at the lower right. */}
            <path fill={u('body')} d={TILE_SOLID} />
            <g clipPath={u('tile')}>
              <rect x="10" y="10" width="80" height="80" fill={u('shade')} />
              {/* The white lower half, with its own softer shading, and the seam where the colours meet. */}
              {!blue && (
                <>
                  <path d={BELLY} fill={u('belly')} />
                  <path d={BELLY} fill={u('bellyshade')} />
                  <path d={SEAM} fill="none" stroke="#003f9f" strokeOpacity="0.28" strokeWidth="1.1" />
                </>
              )}
              <path d={TILE_SOLID} fill="none" stroke={u('rim')} strokeWidth="2.2" />
              <g className="logo-mark-gloss">
                <ellipse cx="36" cy="24" rx="30" ry="15" transform="rotate(-8 36 24)" fill={u('gloss')} />
              </g>
            </g>
            {/* The mouth: a smile, and a round gasp for when it is in the air. */}
            <path className="logo-mark-smile" d="M 50.5 75 Q 58 82.5 65.5 75" fill="none" stroke="#0b2a5e" strokeWidth="2.7" strokeLinecap="round" />
            <ellipse className="logo-mark-gasp" cx="58" cy="77.5" rx="3.9" ry="4.6" fill="#0b2a5e" />
            {/* The eye: a socket pressed into the body, with a ball sitting in it. */}
            <circle cx={EYE.x} cy={EYE.y} r={EYE.r + 2.2} fill={u('socket')} />
            <circle cx={EYE.x} cy={EYE.y} r={EYE.r} fill={u('ball')} />
            <g clipPath={u('eye')}>
              <g className="logo-mark-gaze">
                <g className="logo-mark-pupil">
                  <circle cx={EYE.x} cy={EYE.y} r="9.4" fill={u('iris')} />
                  <circle cx={EYE.x} cy={EYE.y} r="9.4" fill="none" stroke="#00337f" strokeOpacity="0.55" strokeWidth="0.9" />
                  <circle cx={EYE.x} cy={EYE.y} r="4.7" fill="#06183a" />
                  <circle cx={EYE.x - 3.4} cy={EYE.y - 3.6} r="2.7" fill="#fff" />
                  <circle cx={EYE.x + 3.3} cy={EYE.y + 3.5} r="1.15" fill="#fff" opacity="0.75" />
                </g>
              </g>
              <rect x={EYE.x - EYE.r} y={EYE.y - EYE.r} width={EYE.r * 2} height={EYE.r * 2} fill={u('brow')} />
              <rect
                className="logo-mark-lid"
                x={EYE.x - EYE.r}
                y={EYE.y - EYE.r}
                width={EYE.r * 2}
                height={EYE.r * 2}
                fill={u('lid')}
              />
            </g>
          </svg>
        </span>
      </span>
    </span>
  );
}

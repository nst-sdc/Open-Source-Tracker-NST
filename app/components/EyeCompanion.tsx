'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { useEyeFollow } from './FollowToggle';
import { LogoMark } from './LogoMark';

/** The eye's size, and how much of it sits above the edge of the block it is perched on, in pixels. */
const SIZE = 36;
const ABOVE = 22;
/** How long the pointer rests on a block before the eye hops over to it. */
const REST_MS = 450;
/** It lands this far to the side of the pointer, so it is never under it. */
const BESIDE = 56;
/** A resting pointer this far along the same block calls the eye over. */
const CALL_PX = 180;
const HOP_MS = 460;
const SCROLL_SETTLE_MS = 160;
/** Blocks smaller than this are not worth perching on. */
const MIN_W = 160;
const MIN_H = 70;
/** Sections where it stays away: work screens, a page with its own moving map, and forms. */
const AWAY = ['/admin', '/roadmap', '/join', '/login', '/forms', '/interest'];
/** How often it checks that the block it sits on is still there and showing. */
const CHECK_MS = 600;

function showing(node: Element): boolean {
  const box = node.getBoundingClientRect();
  return node.isConnected && box.width >= MIN_W && box.height >= MIN_H && getComputedStyle(node).visibility === 'visible';
}

/**
 * One eye that keeps the visitor company down a page: it perches on the top
 * edge of the block the pointer rests on, and hops to the next block as the
 * page scrolls, on every page but the sections in AWAY. Pressing it, or the
 * button beside the theme button, switches it off, which is remembered. It is
 * left out on touch screens and for reduced motion.
 *
 * `perches` is a CSS selector for the blocks it may sit on.
 */
export function EyeCompanion({
  perches = 'main .shadow-card, main .rounded-2xl.border, [data-eye-read]',
}: {
  perches?: string;
}) {
  const path = usePathname() ?? '/';
  const { following, setFollowing } = useEyeFollow();
  const [able, setAble] = useState(false);
  const root = useRef<HTMLButtonElement>(null);
  const jump = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const touch = window.matchMedia('(hover: none)').matches;
    // Decided after mount, since the server cannot know the device.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAble(!calm && !touch);
  }, []);
  const away = AWAY.some((section) => path === section || path.startsWith(`${section}/`));
  const on = able && following && !away;

  useEffect(() => {
    if (!on) return;
    const el = root.current;
    if (!el) return;
    let perch: Element | null = null;
    let at = 0; // the eye's centre along the page, in pixels
    let rest = 0;
    let settle = 0;

    const candidates = () => Array.from(document.querySelectorAll(perches)).filter(showing);

    const sit = (target: Element, nearX?: number, hop = true) => {
      const box = target.getBoundingClientRect();
      const wanted = nearX === undefined ? box.left + 64 : nearX + (nearX + BESIDE > box.right - 28 ? -BESIDE : BESIDE);
      const x = Math.min(Math.max(wanted, box.left + 28), box.right - 28);
      at = x + window.scrollX;
      el.style.left = `${at - SIZE / 2}px`;
      el.style.top = `${box.top + window.scrollY - ABOVE}px`;
      el.style.opacity = '1';
      if (hop && perch) {
        jump.current?.animate(
          [
            { translate: '0 0', scale: '1 1' },
            { translate: '0 -38px', scale: '0.96 1.06', offset: 0.45 },
            { translate: '0 0', scale: '1.1 0.86', offset: 0.88 },
            { translate: '0 0', scale: '1 1' },
          ],
          { duration: HOP_MS + 120, easing: 'ease-out' },
        );
      }
      perch = target;
    };

    const onMove = (e: PointerEvent) => {
      window.clearTimeout(rest);
      const { clientX, clientY } = e;
      rest = window.setTimeout(() => {
        const under = document.elementFromPoint(clientX, clientY);
        if (!under || el.contains(under)) return;
        const target = under.closest(perches);
        if (!target || !candidates().includes(target)) return;
        if (target !== perch || Math.abs(clientX + window.scrollX - at) > CALL_PX) sit(target, clientX);
      }, REST_MS);
    };

    /** After a scroll: if its block has left the screen, hop to the one nearest the upper part of it. */
    const follow = () => {
      const seen = (node: Element) => {
        const top = node.getBoundingClientRect().top;
        return top > 76 && top < window.innerHeight - 60;
      };
      if (perch && showing(perch) && seen(perch)) return;
      const aim = window.innerHeight * 0.35;
      const next = candidates()
        .filter(seen)
        .sort((a, b) => Math.abs(a.getBoundingClientRect().top - aim) - Math.abs(b.getBoundingClientRect().top - aim))[0];
      if (next) sit(next);
    };
    const onScroll = () => {
      window.clearTimeout(settle);
      settle = window.setTimeout(follow, SCROLL_SETTLE_MS);
    };
    const onResize = () => {
      if (perch && showing(perch)) sit(perch, at - window.scrollX - BESIDE, false);
    };

    const first = window.setTimeout(follow, 600);
    // A block can close under it (an opened deadline card) or be replaced by new results.
    const check = window.setInterval(() => {
      if (perch && !showing(perch)) follow();
    }, CHECK_MS);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(check);
      window.clearTimeout(rest);
      window.clearTimeout(settle);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [on, perches, path]);

  if (!on) return null;
  return createPortal(
    <button
      ref={root}
      type="button"
      className="eye-companion"
      style={{ opacity: 0, transitionDuration: `${HOP_MS}ms` }}
      onClick={() => setFollowing(false)}
      aria-label="Stop the eye following me"
      title="Press to stop me following you"
    >
      <span ref={jump} className="eye-companion-jump">
        <LogoMark far={260} className="logo-mark-mid h-9 w-9" label="" />
      </span>
    </button>,
    document.body,
  );
}

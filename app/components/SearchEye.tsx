'use client';

import { useEffect, useRef } from 'react';
import { LogoMark, typingPoint } from './LogoMark';

/** Half the eye's width, and the nearest it comes to either end of the box, in pixels. */
const HALF = 20;

/**
 * The tracker's eye on a search box: it peeks over the top edge and walks along
 * it to stay above the letter being typed, then goes back to the right-hand end
 * when the box is left. Put it just before the `<input>`, inside a wrapper with
 * the classes `relative isolate`.
 */
export function SearchEye() {
  const root = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = root.current;
    const field = el?.parentElement?.querySelector('input');
    if (!el || !field) return;
    const rest = () => el.style.setProperty('--walk', `${field.clientWidth - HALF * 2.2}px`);
    const walk = () => {
      if (document.activeElement !== field) return rest();
      const x = typingPoint(field).x - field.getBoundingClientRect().left;
      el.style.setProperty('--walk', `${Math.min(Math.max(x, HALF * 1.2), field.clientWidth - HALF * 1.2)}px`);
    };
    rest();
    const events = ['input', 'focus', 'blur', 'keyup', 'click', 'scroll'] as const;
    events.forEach((name) => field.addEventListener(name, walk));
    window.addEventListener('resize', walk);
    return () => {
      events.forEach((name) => field.removeEventListener(name, walk));
      window.removeEventListener('resize', walk);
    };
  }, []);

  return (
    <span ref={root} className="logo-peek logo-peek-field" aria-hidden="true">
      <LogoMark far={220} className="logo-mark-mid logo-peek-mark h-10 w-10" label="" />
    </span>
  );
}

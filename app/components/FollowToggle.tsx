'use client';

import { useCallback, useSyncExternalStore } from 'react';

const OFF_KEY = 'eye-companion:off'; // the old on/off switch
const MODE_KEY = 'pet-mode';
const CHANGE_EVENT = 'eye-companion:change';

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/**
 * The three positions of the pet's switch: the blue and white look, the all
 * blue look, and asleep (all blue, lying on its pillow, leaving the visitor
 * alone). The look applies to every drawing of the mark; sleep only to the
 * pet that walks the page. There is a fourth, 'off', which the switch never
 * goes to: it is where someone is who switched the follower off before the
 * switch had three positions, and for them the pet stays away until they
 * press the switch.
 */
export type PetMode = 'duo' | 'blue' | 'sleep' | 'off';
const ORDER: PetMode[] = ['duo', 'blue', 'sleep'];

function readMode(): PetMode {
  try {
    const stored = window.localStorage.getItem(MODE_KEY);
    if (stored === 'duo' || stored === 'blue' || stored === 'sleep') return stored;
    return window.localStorage.getItem(OFF_KEY) === '1' ? 'off' : 'duo';
  } catch {
    return 'duo';
  }
}

/** Which position the pet's switch is in. Blue and white by default; remembered on this device. */
export function usePetMode() {
  // The server cannot know the stored choice, so it renders the default and the browser corrects it.
  const mode = useSyncExternalStore(subscribe, readMode, () => 'duo' as PetMode);
  const setMode = useCallback((next: PetMode) => {
    try {
      window.localStorage.setItem(MODE_KEY, next);
      window.localStorage.removeItem(OFF_KEY);
    } catch {
      // Blocked storage: the choice will not outlive this page.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);
  return { mode, setMode };
}

const LABEL: Record<PetMode, string> = {
  duo: 'Pet: blue and white. Press for the all blue one.',
  blue: 'Pet: all blue. Press to put it to sleep.',
  sleep: 'Pet: asleep. Press to wake it.',
  off: 'Pet: switched off. Press to bring it back.',
};

/**
 * The pet's switch, beside the theme button: each press moves to the next of
 * its three positions. It is hidden where the pet never appears: touch
 * screens and reduced motion.
 */
export function FollowToggle({ className = '' }: { className?: string }) {
  const { mode, setMode } = usePetMode();
  return (
    <button
      type="button"
      onClick={() => setMode(ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length])}
      aria-label={LABEL[mode]}
      title={LABEL[mode]}
      className={`follow-toggle h-9 w-9 place-items-center rounded-[9px] border border-line-strong bg-ground transition-colors hover:border-line-heavy hover:text-ink ${mode === 'sleep' || mode === 'off' ? 'text-ink-mid' : 'text-brand-500'} ${className}`}
    >
      <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {mode === 'sleep' || mode === 'off' ? (
          <>
            <path d="M3 10.5c2.2 2.6 5.3 4 9 4s6.800-1.400 9-4" />
            <path d="M12 14.500v3M6.800 13.400l-1.500 2.600M17.200 13.400l1.500 2.600" />
          </>
        ) : (
          <>
            {/* Blue and white: an open eye. All blue: the same eye, filled in. */}
            <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" fill={mode === 'blue' ? 'currentColor' : 'none'} fillOpacity={0.3} />
            <circle cx="12" cy="12" r="2.8" fill="currentColor" />
          </>
        )}
      </svg>
    </button>
  );
}

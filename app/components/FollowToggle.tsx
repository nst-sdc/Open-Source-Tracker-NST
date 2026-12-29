'use client';

import { useCallback, useSyncExternalStore } from 'react';

const OFF_KEY = 'eye-companion:off';
const CHANGE_EVENT = 'eye-companion:change';

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

function readFollowing(): boolean {
  try {
    return window.localStorage.getItem(OFF_KEY) !== '1';
  } catch {
    return true;
  }
}

/** Whether the eye that follows the visitor down the page is switched on. On by default; remembered on this device. */
export function useEyeFollow() {
  // The server cannot know the stored choice, so it renders as on and the browser corrects it.
  const following = useSyncExternalStore(subscribe, readFollowing, () => true);
  const setFollowing = useCallback((on: boolean) => {
    try {
      if (on) window.localStorage.removeItem(OFF_KEY);
      else window.localStorage.setItem(OFF_KEY, '1');
    } catch {
      // Blocked storage: the choice will not outlive this page.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);
  return { following, setFollowing };
}

/**
 * Switches the following eye on and off, beside the theme button. It is hidden
 * where the follower never appears: touch screens and reduced motion.
 */
export function FollowToggle({ className = '' }: { className?: string }) {
  const { following, setFollowing } = useEyeFollow();
  const label = following ? 'Stop the eye following me' : 'Let the eye follow me';
  return (
    <button
      type="button"
      onClick={() => setFollowing(!following)}
      aria-label={label}
      aria-pressed={following}
      title={label}
      className={`follow-toggle h-9 w-9 place-items-center rounded-[9px] border border-line-strong bg-ground transition-colors hover:border-line-heavy hover:text-ink ${following ? 'text-brand-500' : 'text-ink-mid'} ${className}`}
    >
      <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {following ? (
          <>
            <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
            <circle cx="12" cy="12" r="2.8" fill="currentColor" />
          </>
        ) : (
          <>
            <path d="M3 10.5c2.2 2.6 5.3 4 9 4s6.800-1.400 9-4" />
            <path d="M12 14.500v3M6.800 13.400l-1.500 2.600M17.200 13.400l1.500 2.600" />
          </>
        )}
      </svg>
    </button>
  );
}

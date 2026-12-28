'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { HEARTBEAT_MS } from '@/lib/presence-shared';

const VISITOR_KEY = 'ost_visitor'; // the same id UsageBeacon uses
/** How long each figure stays up before the pill swaps to the other. */
const SWAP_MS = 4000;

function visitorId(): string | null {
  try {
    const known = localStorage.getItem(VISITOR_KEY);
    if (known) return known;
    const id = crypto.randomUUID();
    localStorage.setItem(VISITOR_KEY, id);
    return id;
  } catch {
    return null;
  }
}

/**
 * A small counter that alternates "N online now" and "M here today", fixed just under the top bar on the left on wide screens (the most-seen corner), and bottom-right beside the chat button on smaller ones.
 * Reports in once a minute while the tab is visible, and hides itself when
 * the count is not available.
 */
export default function OnlineNow() {
  const pathname = usePathname();
  const [counts, setCounts] = useState<{ online: number; today: number } | null>(null);
  const [showToday, setShowToday] = useState(false);
  const hidden = !pathname || pathname.startsWith('/admin');

  useEffect(() => {
    if (hidden) return;
    let stopped = false;
    const beat = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await fetch('/api/presence', { method: 'POST', body: JSON.stringify({ v: visitorId() }), cache: 'no-store' });
        const data = (await res.json()) as { online?: number | null; today?: number | null };
        if (!stopped) setCounts(typeof data.online === 'number' && typeof data.today === 'number' ? { online: data.online, today: data.today } : null);
      } catch {
        if (!stopped) setCounts(null);
      }
    };
    void beat();
    const timer = setInterval(beat, HEARTBEAT_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') void beat(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { stopped = true; clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [hidden]);

  // With two figures to show, the pill alternates between them.
  const both = counts !== null && counts.today > counts.online;
  useEffect(() => {
    if (!both) return;
    const swap = setInterval(() => setShowToday((v) => !v), SWAP_MS);
    return () => clearInterval(swap);
  }, [both]);

  if (hidden || counts === null) return null;
  const n = (v: number) => v.toLocaleString('en-IN');
  const today = both && showToday;
  const label = both ? `${n(counts.online)} online now, ${n(counts.today)} today` : `${n(counts.online)} online now`;
  return (
    <div
      className="fixed bottom-[1.7rem] right-[5.25rem] min-[1400px]:bottom-auto min-[1400px]:right-auto min-[1400px]:left-4 min-[1400px]:top-[4.5rem] z-40 flex items-center gap-2 rounded-full border border-line bg-ground/90 px-3 py-1.5 text-xs text-ink-mid shadow-card backdrop-blur print:hidden"
      title="Browsers with the tracker open in the last few minutes, and different browsers seen today"
      role="img"
      aria-label={label}
    >
      <span className="relative flex h-2 w-2" aria-hidden="true">
        <span className={`absolute inline-flex h-full w-full rounded-full opacity-60 motion-safe:animate-ping ${today ? 'bg-brand-500' : 'bg-success-600'}`} />
        <span className={`relative inline-flex h-2 w-2 rounded-full ${today ? 'bg-brand-500' : 'bg-success-600'}`} />
      </span>
      {/* key restarts the fade each time the text swaps */}
      <span key={today ? 'today' : 'online'} className="online-now-swap whitespace-nowrap" aria-hidden="true">
        <span className="font-[700] text-ink tabular-nums">{n(today ? counts.today : counts.online)}</span> {today ? 'here today' : 'online now'}
      </span>
    </div>
  );
}

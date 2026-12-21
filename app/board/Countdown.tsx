'use client';

import { useEffect, useRef, useState } from 'react';
import { formatOpensAt, timeLeft, type TimeLeft } from '@/lib/workshop';

/**
 * What students see on /board before the workshop: a clock counting down
 * to the opening, what is waiting behind it, and a sign-in so they are
 * ready the moment it opens. Ticks every second; when it reaches zero it
 * asks the page to load the board.
 */
export function WorkshopCountdown({ opensAt, waiting, onOpen }: { opensAt: string; waiting?: { issues: number; orgs: number }; onOpen: () => void }) {
  const [left, setLeft] = useState<TimeLeft>(() => timeLeft(opensAt));
  const fired = useRef(false);

  useEffect(() => {
    const tick = () => {
      const next = timeLeft(opensAt);
      setLeft(next);
      if (next.total === 0 && !fired.current) {
        fired.current = true;
        onOpen();
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [opensAt, onOpen]);

  const pad = (n: number) => String(n).padStart(2, '0');
  const units: Array<[string, string]> = [
    ['Days', String(left.days)],
    ['Hours', pad(left.hours)],
    ['Minutes', pad(left.minutes)],
    ['Seconds', pad(left.seconds)],
  ];

  return (
    <main className="min-h-screen bg-panel">
      <div className="relative overflow-hidden pt-16 pb-20 px-4">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="absolute top-0 left-1/3 w-[520px] h-[360px] rounded-full bg-brand-100/40 blur-[110px]" />
          <div className="absolute top-10 right-1/4 w-[420px] h-[300px] rounded-full bg-violet-100/40 blur-[110px]" />
        </div>

        <div className="relative max-w-3xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 bg-ground border border-line rounded-full px-4 py-1.5 text-xs text-brand-600 mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-500 animate-pulse" aria-hidden="true" />
            Issue workshop
          </div>
          <h1 className="text-5xl md:text-6xl font-[650] text-ink tracking-tight mb-4">
            The board opens <span className="text-brand-600">{formatOpensAt(opensAt)}</span>
          </h1>
          <p className="text-ink-soft text-lg max-w-xl mx-auto">
            Real problems in GSoC organisations&apos; own repositories and sites, picked and checked for this cohort.
            When the clock hits zero the list appears and claiming starts.
          </p>

          <div role="timer" aria-live="off" aria-label={`Opens in ${left.days} days, ${left.hours} hours, ${left.minutes} minutes`} className="mt-10 grid grid-cols-4 gap-2 sm:gap-4 max-w-xl mx-auto">
            {units.map(([label, value]) => (
              <div key={label} className="bg-ground border border-line rounded-2xl px-2 py-4 sm:py-6 shadow-card">
                <div className="text-3xl sm:text-5xl font-[650] text-ink tabular-nums leading-none">{value}</div>
                <div className="text-ink-soft text-[11px] sm:text-xs uppercase tracking-wider mt-2">{label}</div>
              </div>
            ))}
          </div>

          {waiting && waiting.issues > 0 && (
            <p className="mt-8 text-ink-mid text-sm">
              <span className="font-[650] text-ink tabular-nums">{waiting.issues.toLocaleString('en-IN')}</span> issues across{' '}
              <span className="font-[650] text-ink tabular-nums">{waiting.orgs}</span> organisations are waiting, and more are being checked.
            </p>
          )}

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <a href={`/api/auth/github?next=${encodeURIComponent('/board')}`} className="rounded-xl px-5 py-2.5 text-sm font-[550] bg-ink text-ground hover:opacity-90 transition-all">
              Sign in with GitHub now
            </a>
            <a href="/issues" className="rounded-xl px-5 py-2.5 text-sm font-[550] border border-line text-ink-mid hover:border-line-strong transition-all">
              Brush up on common PR problems
            </a>
          </div>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 pb-24">
        <div className="bg-ground border border-line rounded-2xl p-6 sm:p-8">
          <h2 className="text-sm font-[650] text-ink uppercase tracking-wider mb-4">How the workshop runs</h2>
          <ol className="space-y-3 text-sm text-ink-mid">
            {[
              ['Claim', 'Pick an issue from the board. A claim is tied to your GitHub account, so two people never send the same fix to the same project. You hold up to three at a time.'],
              ['Check', 'Open the file on the default branch and confirm the problem is still there. Search the project’s open issues and pull requests for the same fix, and read its CONTRIBUTING file.'],
              ['Fix upstream', 'Open the pull request on the project itself (and an issue first, if the project asks for one). Write it yourself and explain what you checked.'],
              ['Submit', 'Paste your pull request link on the board. An admin closes the issue once it is in, and your slot comes back.'],
            ].map(([title, text], i) => (
              <li key={title} className="flex gap-4">
                <span className="w-7 h-7 rounded-full bg-brand-0 border border-brand-100 text-brand-700 text-xs font-[650] flex items-center justify-center shrink-0 tabular-nums">{i + 1}</span>
                <span><strong className="text-ink font-[600]">{title}.</strong> {text}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </main>
  );
}

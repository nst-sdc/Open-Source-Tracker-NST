'use client';

import { useCallback, useEffect, useState } from 'react';
import { MAX_ORG_CHOICES, type OrgChoice } from '@/lib/org-choices-shared';

export interface MyOrgs {
  /** null until the first answer: nothing is shown as signed out before we know. */
  signedIn: boolean | null;
  /** Signed in and on the tracker's roster: only then can organisations be chosen. */
  onRoster: boolean;
  orgs: OrgChoice[];
  max: number;
  /** Login being saved right now, if any. */
  busy: string | null;
  error: string | null;
  has: (login: string) => boolean;
  add: (login: string) => Promise<void>;
  remove: (login: string) => Promise<void>;
}

/** The signed-in person's chosen organisations, read once and kept in step with every add and remove. */
export function useMyOrgs(): MyOrgs {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [onRoster, setOnRoster] = useState(false);
  const [orgs, setOrgs] = useState<OrgChoice[]>([]);
  const [max, setMax] = useState(MAX_ORG_CHOICES);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/org-choices')
      .then(async (r) => {
        if (!alive || !r.ok) return;
        const d = (await r.json()) as { signedIn: boolean; onRoster?: boolean; orgs: OrgChoice[]; max: number };
        setSignedIn(d.signedIn); setOnRoster(!!d.onRoster); setOrgs(d.orgs ?? []); setMax(d.max ?? MAX_ORG_CHOICES);
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const send = useCallback(async (login: string, init: RequestInit, url: string) => {
    setBusy(login); setError(null);
    try {
      const r = await fetch(url, init);
      const d = (await r.json().catch(() => ({}))) as { orgs?: OrgChoice[]; error?: string };
      if (r.ok && d.orgs) setOrgs(d.orgs);
      else setError(d.error ?? 'Could not save right now. Try again shortly.');
    } catch {
      setError('Could not save right now. Try again shortly.');
    } finally {
      setBusy(null);
    }
  }, []);

  const has = useCallback((login: string) => orgs.some((o) => o.login.toLowerCase() === login.toLowerCase()), [orgs]);
  const add = useCallback((login: string) => send(login, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ org: login }) }, '/api/org-choices'), [send]);
  const remove = useCallback((login: string) => send(login, { method: 'DELETE' }, `/api/org-choices?org=${encodeURIComponent(login)}`), [send]);

  return { signedIn, onRoster, orgs, max, busy, error, has, add, remove };
}

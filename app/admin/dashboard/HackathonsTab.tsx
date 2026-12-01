'use client';

import { useEffect, useState } from 'react';
import { awardFor, memberKey, type Hackathon, type HackathonOverrides } from '@/lib/hackathons';

/**
 * Hackathons: NST submissions to WeMakeDevs hackathons. Discover reads the
 * site's hackathon list; Scan reads one hackathon's project cards and each
 * hacker's profile (in steps, stored as it goes) and keeps the projects with
 * an NST student on them. Each submission can carry an award and can be
 * hidden from the public page.
 */
type Scan = { slug: string; running: boolean; cursor: number; total: number; fetched: number; note: string };

export default function HackathonsTab() {
  const [hackathons, setHackathons] = useState<Hackathon[]>([]);
  const [overrides, setOverrides] = useState<HackathonOverrides>({ hidden: [], awards: {}, manual: {} });
  const [addForm, setAddForm] = useState<{ slug: string; title: string; blurb: string; githubs: string; code: string; demo: string; award: string } | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [reload, setReload] = useState(0);
  const [slugInput, setSlugInput] = useState('');

  useEffect(() => {
    fetch('/api/admin/hackathons').then((r) => r.json()).then((d) => { setHackathons(d.hackathons ?? []); setOverrides(d.overrides ?? { hidden: [], awards: {}, manual: {} }); }).catch(() => setError('Could not load hackathons.'));
  }, [reload]);

  async function post(body: object) {
    const res = await fetch('/api/admin/hackathons', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error ?? `HTTP ${res.status}`);
    return d;
  }

  async function discover() {
    setBusy(true); setError('');
    try {
      const d = await post({ action: 'discover' });
      setHackathons(d.hackathons);
      setError(d.added.length ? '' : 'No new hackathons on the WeMakeDevs page.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Discover failed'); }
    setBusy(false);
  }

  async function runScan(slug: string) {
    setError('');
    let cursor = 0;
    setScan({ slug, running: true, cursor, total: 0, fetched: 0, note: 'reading the projects page…' });
    try {
      for (let step = 0; step < 200; step++) {
        const d = await post({ action: 'scan', slug, cursor });
        cursor = d.cursor;
        setScan({ slug, running: !d.done, cursor, total: d.total, fetched: d.fetched, note: d.note });
        if (d.done) break;
      }
      setReload((x) => x + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Scan failed');
      setScan((s) => (s ? { ...s, running: false } : s));
    }
  }

  async function saveAward(key: string) {
    try { const d = await post({ action: 'award', key, award: draft[key] ?? '' }); setOverrides(d.overrides); } catch (e) { setError(e instanceof Error ? e.message : 'Could not save'); }
  }
  async function toggleHidden(key: string) {
    try { const d = await post({ action: 'hide', key, hidden: !overrides.hidden.includes(key) }); setOverrides(d.overrides); } catch (e) { setError(e instanceof Error ? e.message : 'Could not save'); }
  }
  async function addManual() {
    if (!addForm) return;
    try {
      const links = [addForm.code.trim() ? { label: 'Code', url: addForm.code.trim() } : null, addForm.demo.trim() ? { label: 'Demo', url: addForm.demo.trim() } : null].filter(Boolean);
      const d = await post({ action: 'add', slug: addForm.slug, title: addForm.title, blurb: addForm.blurb, githubs: addForm.githubs.split(/[\s,]+/), links, award: addForm.award });
      setOverrides(d.overrides);
      setAddForm(null);
      setOpen(addForm.slug);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not add'); }
  }
  async function mapMember(key: string, slug: string, current?: string) {
    const github = window.prompt('GitHub login on the roster for this member (empty to clear the mapping):', current ?? '');
    if (github === null) return;
    try { const d = await post({ action: 'map', key, slug, github }); setOverrides(d.overrides); } catch (e) { setError(e instanceof Error ? e.message : 'Could not map'); }
  }
  async function deleteManual(key: string) {
    try { const d = await post({ action: 'delete', key }); setOverrides(d.overrides); } catch (e) { setError(e instanceof Error ? e.message : 'Could not delete'); }
  }
  async function remove(slug: string) {
    if (!confirm(`Remove ${slug} from the hackathons page?`)) return;
    try { await post({ action: 'remove', slug }); setReload((x) => x + 1); } catch (e) { setError(e instanceof Error ? e.message : 'Could not remove'); }
  }

  const allSubs = (h: Hackathon) => [...h.submissions, ...(overrides.manual?.[h.slug] ?? [])];
  const counts = (h: Hackathon) => {
    const hidden = new Set(overrides.hidden);
    const shown = allSubs(h).filter((s) => !hidden.has(s.key));
    return { shown: shown.length, students: new Set(shown.flatMap((s) => s.members.filter((m) => m.campus || m.onRoster).map((m) => m.slug))).size };
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-[650] text-ink">Hackathons</h2>
          <p className="text-ink-soft text-sm mt-0.5 max-w-2xl">NST submissions to WeMakeDevs hackathons, from the public project listings. Discover adds hackathons from the site; Scan reads a hackathon&apos;s projects and each hacker&apos;s profile and keeps the ones with an NST student. Set awards here once winners are announced.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={discover} disabled={busy} className="border border-line hover:border-line-strong text-ink-mid font-[550] px-3.5 py-2 rounded-xl text-sm transition-all disabled:opacity-40">{busy ? 'Reading…' : 'Discover hackathons'}</button>
          <form onSubmit={(e) => { e.preventDefault(); const s = slugInput.trim().toLowerCase(); if (/^[a-z0-9-]+$/.test(s)) { setSlugInput(''); runScan(s); } }} className="flex items-center gap-1.5" title="A challenge the index does not list, by the slug in its URL (wemakedevs.org/hackathons/<slug>)">
            <input value={slugInput} onChange={(e) => setSlugInput(e.target.value)} placeholder="or scan a slug, e.g. wispr" className="bg-ground border border-line rounded-xl px-3 py-2 text-ink placeholder:text-ink-soft text-sm focus:outline-none focus:border-violet-100 w-52" />
            <button type="submit" disabled={scan?.running || !slugInput.trim()} className="border border-line hover:border-line-strong text-ink-mid font-[550] px-3 py-2 rounded-xl text-sm disabled:opacity-40">Scan</button>
          </form>
        </div>
      </div>
      {error && <p className="text-error-600 text-sm mb-4 bg-error-0 border border-error-100 rounded-xl px-4 py-2.5">{error}</p>}
      {scan && (
        <div className="mb-4 bg-panel border border-line rounded-xl px-4 py-2.5 text-sm text-ink-mid">
          <span className="font-[600] text-ink">{scan.slug}</span>: {scan.running ? 'scanning' : 'done'} · {scan.note}{scan.total ? ` · ${scan.fetched}/${scan.total} hackers read` : ''}
        </div>
      )}
      {hackathons.length === 0 ? (
        <p className="text-ink-soft text-sm">No hackathons yet. Press Discover, then Scan each one.</p>
      ) : (
        <div className="space-y-3">
          {hackathons.map((h) => {
            const c = counts(h);
            const isOpen = open === h.slug;
            return (
              <div key={h.slug} className="bg-ground border border-line rounded-2xl">
                <div className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <button type="button" onClick={() => setOpen(isOpen ? null : h.slug)} className="text-left flex-1 min-w-[200px]">
                    <div className="font-[600] text-ink">{h.name} <span className="text-ink-faint font-[450]">/{h.slug}</span></div>
                    <div className="text-[12.5px] text-ink-soft mt-0.5">
                      {h.scannedAt ? `${h.projectsTotal ?? 0} projects · ${c.shown} NST submissions · ${c.students} students · scanned ${new Date(h.scannedAt).toLocaleDateString('en-GB')}` : 'not scanned yet'}
                      {(overrides.manual?.[h.slug]?.length ?? 0) > 0 && ` · ${overrides.manual![h.slug].length} added by hand`}
                    </div>
                  </button>
                  <a href={`${h.url}/projects`} target="_blank" rel="noopener noreferrer" className="text-[12.5px] text-brand-600 hover:text-brand-500">listing ↗</a>
                  <button type="button" onClick={() => runScan(h.slug)} disabled={scan?.running} className="bg-gold-400 disabled:opacity-40 text-ink-on-accent font-[550] px-3.5 py-1.5 rounded-xl text-sm">{h.scannedAt ? 'Rescan' : 'Scan'}</button>
                  <button type="button" onClick={() => setAddForm({ slug: h.slug, title: '', blurb: '', githubs: '', code: '', demo: '', award: '' })} className="border border-line hover:border-line-strong text-ink-mid px-3 py-1.5 rounded-xl text-sm">+ Add by hand</button>
                  <button type="button" onClick={() => remove(h.slug)} className="text-[12.5px] text-ink-soft hover:text-error-500">remove</button>
                </div>
                {addForm?.slug === h.slug && (
                  <div className="border-t border-line px-5 py-4 bg-panel/50 space-y-2">
                    <p className="text-ink-soft text-xs font-[550] uppercase tracking-wider">Add a submission by hand</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input value={addForm.title} onChange={(e) => setAddForm({ ...addForm, title: e.target.value })} placeholder="Project title *" className="bg-ground border border-line rounded-xl px-3 py-2 text-ink placeholder:text-ink-soft text-sm focus:outline-none focus:border-violet-100" />
                      <input value={addForm.githubs} onChange={(e) => setAddForm({ ...addForm, githubs: e.target.value })} placeholder="GitHub logins, comma separated *" className="bg-ground border border-line rounded-xl px-3 py-2 text-ink placeholder:text-ink-soft text-sm focus:outline-none focus:border-violet-100" />
                      <input value={addForm.code} onChange={(e) => setAddForm({ ...addForm, code: e.target.value })} placeholder="Code URL (optional)" className="bg-ground border border-line rounded-xl px-3 py-2 text-ink placeholder:text-ink-soft text-sm focus:outline-none focus:border-violet-100" />
                      <input value={addForm.demo} onChange={(e) => setAddForm({ ...addForm, demo: e.target.value })} placeholder="Demo URL (optional)" className="bg-ground border border-line rounded-xl px-3 py-2 text-ink placeholder:text-ink-soft text-sm focus:outline-none focus:border-violet-100" />
                      <input value={addForm.award} onChange={(e) => setAddForm({ ...addForm, award: e.target.value })} placeholder="Award (optional, e.g. Winner)" className="bg-ground border border-line rounded-xl px-3 py-2 text-ink placeholder:text-ink-soft text-sm focus:outline-none focus:border-violet-100" />
                      <input value={addForm.blurb} onChange={(e) => setAddForm({ ...addForm, blurb: e.target.value })} placeholder="One line about it (optional)" className="bg-ground border border-line rounded-xl px-3 py-2 text-ink placeholder:text-ink-soft text-sm focus:outline-none focus:border-violet-100" />
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={addManual} disabled={!addForm.title.trim() || !addForm.githubs.trim()} className="bg-gold-400 disabled:opacity-40 text-ink-on-accent font-[550] px-4 py-1.5 rounded-xl text-sm">Add</button>
                      <button type="button" onClick={() => setAddForm(null)} className="text-sm text-ink-soft hover:text-ink px-2">Cancel</button>
                    </div>
                  </div>
                )}
                {isOpen && allSubs(h).length > 0 && (
                  <div className="border-t border-line divide-y divide-line">
                    {allSubs(h).map((s) => {
                      const hidden = overrides.hidden.includes(s.key);
                      const manual = (overrides.manual?.[h.slug] ?? []).some((m) => m.key === s.key);
                      return (
                        <div key={s.key} className={`px-5 py-3 ${hidden ? 'opacity-50' : ''}`}>
                          <div className="flex flex-wrap items-start gap-3">
                            <div className="flex-1 min-w-[240px]">
                              <div className="font-[600] text-ink text-sm">{s.title}{awardFor(h, s, overrides) && <span className="ml-2 text-[11px] px-2 py-0.5 rounded-full bg-gold-0 text-gold-600 border border-gold-100">{awardFor(h, s, overrides)}</span>}{s.track && <span className="ml-2 text-[11px] text-ink-faint">{s.track}</span>}</div>
                              <div className="text-[12px] text-ink-soft mt-0.5">
                                {s.members.map((m0, i) => {
                                  const m = overrides.members?.[memberKey(s.key, m0.slug)] ?? m0;
                                  return (
                                    <span key={m.slug}>
                                      {i > 0 && ' · '}
                                      {m.name}{m.campus ? ` (${m.campus}${m.year ? `, ${m.year}` : ''})` : ''}{m.github ? ` @${m.github}` : ''}
                                      {!manual && <button type="button" onClick={() => mapMember(s.key, m0.slug, m.onRoster ? m.github : '')} className="ml-1 text-[11px] text-brand-600 hover:text-brand-500" title="Tie this member to a roster login">{m.onRoster ? 'remap' : 'map'}</button>}
                                    </span>
                                  );
                                })}
                              </div>
                              <div className="text-[11.5px] text-ink-faint mt-0.5">{s.why}</div>
                              <div className="text-[11.5px] mt-1 flex flex-wrap gap-2">{s.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:text-brand-500">{l.label} ↗</a>)}</div>
                            </div>
                            <div className="flex items-center gap-2">
                              <input value={draft[s.key] ?? overrides.awards[s.key] ?? ''} onChange={(e) => setDraft((d) => ({ ...d, [s.key]: e.target.value }))} placeholder="Award (e.g. 1st place)" className="bg-ground border border-line rounded-lg px-2.5 py-1.5 text-ink placeholder:text-ink-soft text-xs focus:outline-none focus:border-violet-100 w-44" />
                              <button type="button" onClick={() => saveAward(s.key)} className="border border-line hover:border-line-strong text-ink-mid px-2.5 py-1.5 rounded-lg text-xs">Save</button>
                              <button type="button" onClick={() => toggleHidden(s.key)} className="text-xs text-ink-soft hover:text-ink px-2 py-1.5">{hidden ? 'Show' : 'Hide'}</button>
                              {manual && <button type="button" onClick={() => deleteManual(s.key)} className="text-xs text-ink-soft hover:text-error-500 px-2 py-1.5">Delete</button>}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

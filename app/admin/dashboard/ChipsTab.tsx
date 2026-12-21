'use client';

import { useEffect, useState } from 'react';
import { deadlineStatus, formatDate, nextMilestone, statusLabel, type Deadline, type Milestone } from '@/lib/deadlines';

/**
 * Programme chips: the postcards on the right edge of every page. Each chip's
 * dates, words and links are edited here and go live within about a minute;
 * every save keeps the previous list so the last change can be undone.
 * Colours and labels ("Apply before the deadline", red within seven days)
 * are worked out from the dates, as before.
 */
const input = 'bg-ground border border-line rounded-lg px-3 py-1.5 text-sm text-ink placeholder:text-ink-soft focus:outline-none focus:border-line-strong w-full';
const btn = 'px-3 py-1.5 rounded-lg border border-line text-ink-mid text-sm hover:border-line-strong';
const primary = 'px-3 py-1.5 rounded-lg bg-brand-solid hover:bg-brand-solid-hover text-white text-sm font-[550] disabled:opacity-50';
const STATUS_TONE: Record<string, string> = { soon: 'text-red-600', open: 'text-success-600', closed: 'text-ink-faint', upcoming: 'text-brand-600' };

type MDraft = { label: string; at: string; window: '' | 'open' | 'close'; info: boolean; estimated: boolean; note: string; url: string };
type Draft = Omit<Deadline, 'milestones' | 'facts' | 'stamp' | 'more' | 'hidden'> & { stamp: string; more: string; hidden: boolean; facts: string; milestones: MDraft[] };

const toMDraft = (m: Milestone): MDraft => ({ label: m.label, at: m.at, window: m.window ?? '', info: !!m.info, estimated: !!m.estimated, note: m.note ?? '', url: m.url ?? '' });
const blankM = (): MDraft => ({ label: '', at: '', window: '', info: false, estimated: false, note: '', url: '' });
const toDraft = (d: Deadline): Draft => ({ ...d, stamp: d.stamp ?? '', more: d.more ?? '', hidden: !!d.hidden, facts: d.facts.join('\n'), milestones: d.milestones.map(toMDraft) });
const blankDraft = (): Draft => ({ id: '', program: '', short: '', stamp: '', kind: 'published', about: '', facts: '', source: '', url: 'https://', more: '', hidden: false, milestones: [blankM()] });
const fromDraft = (d: Draft) => ({
  ...d, stamp: d.stamp || undefined, more: d.more || undefined,
  facts: d.facts.split('\n').map((f) => f.trim()).filter(Boolean),
  milestones: d.milestones.map((m) => ({ label: m.label, at: m.at.trim(), window: m.window || undefined, info: m.info, estimated: m.estimated, note: m.note || undefined, url: m.url || undefined })),
});

function Editor({ initial, isNew, onSaved, onCancel }: { initial: Draft; isNew: boolean; onSaved: () => void; onCancel: () => void }) {
  const [d, setD] = useState<Draft>(initial);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  const setM = (i: number, patch: Partial<MDraft>) => setD((x) => ({ ...x, milestones: x.milestones.map((m, j) => (j === i ? { ...m, ...patch } : m)) }));
  const removeM = (i: number) => setD((x) => ({ ...x, milestones: x.milestones.filter((_, j) => j !== i) }));

  async function save() {
    setSaving(true); setError('');
    const res = await fetch('/api/admin/deadlines', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fromDraft(d)) });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) { setError(data.error ?? 'Could not save.'); return; }
    onSaved();
  }

  const field = (label: string, el: React.ReactNode, hint?: string, wide = false) => (
    <label className={`flex flex-col gap-1 ${wide ? 'md:col-span-2' : ''}`}>
      <span className="text-xs text-ink-soft">{label}{hint && <span className="text-ink-faint"> · {hint}</span>}</span>
      {el}
    </label>
  );

  return (
    <div className="bg-panel border border-line rounded-xl p-5 space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="text-ink font-[600]">{isNew ? 'New chip' : `Edit ${d.program}`}</h3>
        <div className="flex gap-2">
          <button className={btn} onClick={onCancel}>Cancel</button>
          <button className={primary} onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
      {error && <p className="text-error-600 text-sm">{error}</p>}

      <div className="grid md:grid-cols-2 gap-3">
        {field('Id', <input className={input} value={d.id} disabled={!isNew} onChange={(e) => set({ id: e.target.value.toLowerCase() })} placeholder="lfx-openssf-winter-2027" />, isNew ? 'lowercase, dashes; cannot change later' : 'fixed')}
        {field('Programme', <input className={input} value={d.program} onChange={(e) => set({ program: e.target.value })} placeholder="LFX Mentorship: OpenSSF, Winter 2027" />)}
        {field('Chip title', <input className={input} value={d.short} onChange={(e) => set({ short: e.target.value })} placeholder="LFX" />, 'up to 24 characters')}
        {field('Stamp', <input className={input} value={d.stamp} onChange={(e) => set({ stamp: e.target.value })} placeholder="OpenSSF" />, 'small word under the countdown')}
        {field('Kind', (
          <select className={input} value={d.kind} onChange={(e) => set({ kind: e.target.value as Draft['kind'] })}>
            <option value="published">published (dates announced)</option>
            <option value="expected">expected (estimated from past years)</option>
          </select>
        ))}
        <label className="flex items-center gap-2 text-ink-mid text-sm mt-5">
          <input type="checkbox" checked={d.hidden} onChange={(e) => set({ hidden: e.target.checked })} /> Off the postcard (still shown on /programs if it belongs to a programme there)
        </label>
        {field('Official link', <input className={input} value={d.url} onChange={(e) => set({ url: e.target.value })} />, 'https://')}
        {field('Tracker link', <input className={input} value={d.more} onChange={(e) => set({ more: e.target.value })} placeholder="/organizations?program=lfx" />, 'optional; where clicking the chip goes')}
        {field('Description on hover', <textarea className={input} rows={3} value={d.about} onChange={(e) => set({ about: e.target.value })} />, undefined, true)}
        {field('Facts', <textarea className={input} rows={4} value={d.facts} onChange={(e) => set({ facts: e.target.value })} />, 'one per line', true)}
        {field('Source of the dates', <input className={input} value={d.source} onChange={(e) => set({ source: e.target.value })} placeholder="OpenSSF’s announcement (updated 10 December 2026)." />, undefined, true)}
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-ink text-sm font-[600]">Dates</h4>
          <span className="text-xs text-ink-soft">YYYY-MM-DD counts to the end of that day (UTC); add a time as YYYY-MM-DDTHH:MMZ (UTC: IST minus 5:30). Saved in date order.</span>
        </div>
        <div className="space-y-2">
          {d.milestones.map((m, i) => (
            <div key={i} className="grid grid-cols-12 gap-2 items-center">
              <input className={`${input} col-span-3`} value={m.label} onChange={(e) => setM(i, { label: e.target.value })} placeholder="applications close" />
              <input className={`${input} col-span-2 font-mono`} value={m.at} onChange={(e) => setM(i, { at: e.target.value })} placeholder="2027-01-08" />
              <select className={`${input} col-span-2`} value={m.window} onChange={(e) => setM(i, { window: e.target.value as MDraft['window'] })} title="Marks when applications open or close; sets green / grey">
                <option value="">–</option>
                <option value="open">window opens</option>
                <option value="close">window closes</option>
              </select>
              <input className={`${input} col-span-2`} value={m.note} onChange={(e) => setM(i, { note: e.target.value })} placeholder="note, e.g. 9:30 PM IST" />
              <input className={`${input} col-span-1`} value={m.url} onChange={(e) => setM(i, { url: e.target.value })} placeholder="link" />
              <label className="col-span-1 flex items-center gap-1 text-xs text-ink-mid" title="Shown, can turn the chip red, but never the countdown target"><input type="checkbox" checked={m.info} onChange={(e) => setM(i, { info: e.target.checked })} />info</label>
              <div className="col-span-1 flex items-center gap-2">
                <label className="flex items-center gap-1 text-xs text-ink-mid" title="An estimate, shown with ~"><input type="checkbox" checked={m.estimated} onChange={(e) => setM(i, { estimated: e.target.checked })} />est.</label>
                <button className="text-ink-faint hover:text-error-600 text-xs" onClick={() => removeM(i)} aria-label="Remove date">✕</button>
              </div>
            </div>
          ))}
        </div>
        <button className={`${btn} mt-2`} onClick={() => set({ milestones: [...d.milestones, blankM()] })}>+ Add date</button>
      </div>
    </div>
  );
}

export default function ChipsTab() {
  const [chips, setChips] = useState<Deadline[] | null>(null);
  const [history, setHistory] = useState<Array<{ savedAt: string; count: number }>>([]);
  const [editing, setEditing] = useState<{ draft: Draft; isNew: boolean } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [now, setNow] = useState(0);

  const fetchChips = () => fetch('/api/admin/deadlines').then(async (res) => ({ ok: res.ok, data: await res.json().catch(() => ({})) }));
  const apply = ({ ok, data }: { ok: boolean; data: { chips?: Deadline[]; history?: Array<{ savedAt: string; count: number }>; error?: string } }) => {
    if (!ok || !data.chips) { setError(data.error ?? 'Could not load the chips.'); return; }
    setChips(data.chips); setHistory(data.history ?? []); setError(''); setNow(Date.now());
  };
  const load = () => fetchChips().then(apply);
  useEffect(() => {
    let live = true;
    fetchChips().then((r) => { if (live) apply(r); });
    return () => { live = false; };
  }, []);

  async function remove(d: Deadline) {
    if (!confirm(`Delete the chip "${d.program}"? You can undo this with "Undo last change".`)) return;
    const res = await fetch(`/api/admin/deadlines?id=${encodeURIComponent(d.id)}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setError(data.error ?? 'Could not delete.'); return; }
    setNotice(`Deleted ${d.program}.`); load();
  }
  async function toggleHidden(d: Deadline) {
    const res = await fetch('/api/admin/deadlines', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...d, hidden: !d.hidden }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setError(data.error ?? 'Could not change it.'); return; }
    setNotice(`${d.program} is now ${d.hidden ? 'shown' : 'hidden'}.`); load();
  }
  async function undo() {
    if (!confirm('Put the chips back as they were before the last change?')) return;
    const res = await fetch('/api/admin/deadlines?undo=1', { method: 'PUT' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setError(data.error ?? 'Could not undo.'); return; }
    setNotice('Last change undone.'); load();
  }

  if (editing) {
    return <Editor initial={editing.draft} isNew={editing.isNew} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); setNotice('Saved. It shows on the site within about a minute.'); load(); }} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-ink font-[600]">Programme chips</h2>
          <p className="text-ink-soft text-sm">The postcards on the right edge of every page. Changes go live within about a minute; colours and labels follow the dates.</p>
        </div>
        <div className="flex gap-2">
          <button className={btn} onClick={undo} disabled={history.length === 0} title={history[0] ? `Saved ${new Date(history[0].savedAt).toLocaleString('en-IN')}` : 'Nothing to undo'}>Undo last change{history.length ? ` (${history.length})` : ''}</button>
          <button className={primary} onClick={() => setEditing({ draft: blankDraft(), isNew: true })}>+ New chip</button>
        </div>
      </div>
      {error && <p className="text-error-600 text-sm">{error}</p>}
      {notice && <p className="text-success-600 text-sm">{notice}</p>}
      {!chips ? <p className="text-ink-soft text-sm">Loading…</p> : (
        <div className="bg-panel border border-line rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-ink-soft text-xs uppercase tracking-wider border-b border-line">
                <th className="px-4 py-2.5 font-[550]">Chip</th>
                <th className="px-4 py-2.5 font-[550]">On the site now</th>
                <th className="px-4 py-2.5 font-[550]">Next date</th>
                <th className="px-4 py-2.5 font-[550]"></th>
              </tr>
            </thead>
            <tbody>
              {chips.map((d) => {
                const next = nextMilestone(d, now);
                const status = deadlineStatus(d, now);
                return (
                  <tr key={d.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-2.5">
                      <div className="text-ink font-[550]">{d.short}{d.stamp ? ` · ${d.stamp}` : ''}</div>
                      <div className="text-ink-soft text-xs">{d.program}</div>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {d.hidden ? <span className="text-ink-faint">Off the postcard</span> : !next ? <span className="text-ink-faint">Off (all dates passed)</span> : <span className={`${STATUS_TONE[status]} font-[550]`}>{statusLabel(d, now)}</span>}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-ink-mid">{next ? `${next.label}, ${formatDate(next.at)}` : '–'}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-right space-x-3">
                      <button className="text-xs font-[550] text-brand-600 hover:text-brand-500" onClick={() => setEditing({ draft: toDraft(d), isNew: false })}>Edit</button>
                      <button className="text-xs font-[550] text-ink-mid hover:text-ink" onClick={() => toggleHidden(d)}>{d.hidden ? 'Show' : 'Hide'}</button>
                      <button className="text-ink-faint hover:text-error-600 text-xs font-[550]" onClick={() => remove(d)}>Delete</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

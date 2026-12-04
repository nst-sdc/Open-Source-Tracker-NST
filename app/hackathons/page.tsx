import Link from 'next/link';
import { getHackathons, getOverrides } from '@/lib/kv-hackathons';
import { publicSubmissions } from '@/lib/hackathons';

export const revalidate = 600;
export const metadata = { title: 'Hackathons — Opensource Tracker NST' };

const CAMPUS_CLASS: Record<string, string> = {
  Rishihood: 'bg-brand-0 text-brand-600 border-brand-100',
  ADYPU: 'bg-violet-0 text-violet-600 border-violet-100',
  SVYASA: 'bg-success-0 text-success-600 border-success-100',
  SMRU: 'bg-warning-0 text-warning-600 border-warning-100',
  NST: 'bg-panel text-ink-mid border-line',
};

/**
 * What NST students built at WeMakeDevs hackathons: every submission with
 * one of ours on the team, from the public listings, with the team, the
 * code and the demo. Awards appear once an admin records them.
 */
export default async function HackathonsPage() {
  const [hackathons, overrides] = await Promise.all([getHackathons(), getOverrides()]);
  const shown = hackathons
    .map((h) => ({ ...h, submissions: publicSubmissions(h, overrides) }))
    .filter((h) => h.submissions.length > 0)
    .sort((a, b) => (b.scannedAt ?? '').localeCompare(a.scannedAt ?? ''));
  const totalSubs = shown.reduce((n, h) => n + h.submissions.length, 0);
  const students = new Set(shown.flatMap((h) => h.submissions.flatMap((s) => s.members.filter((m) => m.campus || m.onRoster).map((m) => m.github ?? m.slug))));
  const awards = shown.reduce((n, h) => n + h.submissions.filter((s) => s.award).length, 0);

  return (
    <main className="min-h-screen bg-panel">
      <div className="relative overflow-hidden pt-14 pb-10 px-4">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="absolute top-0 left-1/3 w-[500px] h-[350px] rounded-full bg-violet-100/40 blur-[100px]" />
        </div>
        <div className="relative max-w-6xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 bg-panel border border-line rounded-full px-4 py-1.5 text-xs text-violet-600/80 mb-6">Built in a weekend, shipped in public</div>
          <h1 className="text-5xl md:text-6xl font-[650] text-ink mb-4 tracking-tight">Hackathons</h1>
          <p className="text-ink-soft text-lg max-w-xl mx-auto mb-10">
            What NST students built and submitted at WeMakeDevs hackathons: the project, the team, the code and the demo.
          </p>
          {totalSubs > 0 && (
            <div className="flex flex-wrap justify-center gap-3">
              {[{ label: 'Hackathons', value: shown.length }, { label: 'Submissions', value: totalSubs }, { label: 'Students', value: students.size }, ...(awards ? [{ label: 'Awards', value: awards }] : [])].map((s) => (
                <div key={s.label} className="bg-ground border border-line rounded-2xl px-8 py-4">
                  <div className="text-3xl font-[650] text-ink tabular-nums">{s.value}</div>
                  <div className="text-ink-soft text-sm mt-0.5">{s.label}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 pb-24 space-y-16">
        {shown.length === 0 && (
          <div className="text-center py-16">
            <h2 className="text-2xl font-[650] text-ink mb-2">Nothing here yet</h2>
            <p className="text-ink-soft text-sm max-w-sm mx-auto">Submissions appear after the next scan of the WeMakeDevs listings.</p>
          </div>
        )}
        {shown.map((h) => (
          <section key={h.slug} id={h.slug}>
            <div className="flex flex-wrap items-baseline justify-between gap-3 mb-6">
              <div>
                <h2 className="text-2xl md:text-3xl font-[650] text-ink tracking-tight">{h.name}</h2>
                <p className="text-ink-soft text-sm mt-1">
                  {h.when ? `${h.when} · ` : ''}{h.submissions.length} NST {h.submissions.length === 1 ? 'submission' : 'submissions'}
                  {h.projectsTotal ? ` of ${h.projectsTotal.toLocaleString('en-IN')} on the listing` : ''}
                </p>
              </div>
              <a href={h.projectsTotal ? `${h.url}/projects` : h.url} target="_blank" rel="noopener noreferrer" className="text-sm text-brand-600 hover:text-brand-500 underline underline-offset-2">{h.projectsTotal ? 'All projects on WeMakeDevs ↗' : 'On WeMakeDevs ↗'}</a>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {h.submissions.map((s) => (
                <article key={s.key} className={`bg-ground border rounded-2xl p-5 flex flex-col gap-3 ${s.award ? 'border-gold-100 shadow-card' : 'border-line'}`}>
                  {s.award && <div className="inline-flex self-start items-center gap-1.5 text-[11px] font-[600] uppercase tracking-wider px-2.5 py-1 rounded-full bg-gold-0 text-gold-600 border border-gold-100">🏆 {s.award}</div>}
                  <h3 className="font-[650] text-ink leading-snug">{s.title}</h3>
                  {s.blurb && <p className="text-ink-soft text-[13px] leading-relaxed line-clamp-4">{s.blurb}</p>}
                  <div className="flex flex-wrap gap-1.5 mt-auto pt-1">
                    {s.members.map((m) => (
                      <span key={m.slug} className="inline-flex items-center gap-1.5 text-[12px] bg-panel border border-line rounded-lg px-2 py-1 text-ink-mid">
                        {m.github && (m.onRoster || m.campus) ? (
                          <Link href={m.onRoster ? `/contributors/${m.github}` : `https://github.com/${m.github}`} className="font-[550] text-ink hover:text-brand-600">{m.name}</Link>
                        ) : (
                          <span>{m.name}</span>
                        )}
                        {m.campus && <span className={`text-[10px] px-1.5 py-0.5 rounded-md border ${CAMPUS_CLASS[m.campus] ?? 'bg-panel text-ink-soft border-line'}`}>{m.campus}{m.year ? ` · ${m.year.replace(' year', '')}` : ''}</span>}
                      </span>
                    ))}
                  </div>
                  {s.links.length > 0 && (
                    <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                      {s.links.map((l) => (
                        <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="text-[12.5px] font-[550] text-brand-600 hover:text-brand-500">{l.label} ↗</a>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        ))}
        <p className="text-center text-sm text-ink-soft">
          Submitted to one of these and not listed? Make sure your WeMakeDevs profile links your GitHub, or names your college.
        </p>
      </div>
    </main>
  );
}

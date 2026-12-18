import Link from 'next/link';
import { getAchieversKV } from '@/lib/kv-achievers';
import { getDeadlineChips } from '@/lib/kv-deadlines';
import { DEADLINES } from '@/lib/deadlines';
import { PROGRAMS, chipsFor } from '@/lib/programs';
import { conferenceRecordLabel } from '@/lib/conference-record';
import { NextUp, ProgramCompact, TrackTimeline } from './ProgramLive';

export const metadata = { title: 'Paid Open Source Programs — Opensource Tracker NST' };
// Dates come from the chips edited under Admin → Chips; a minute keeps edits close to live.
export const revalidate = 60;

/**
 * The 2027 editions, with what each one does for a student who cannot pay
 * their own way. Dates are the ones the organisers have announced; a
 * conference without them says so rather than guessing. 2028 editions are
 * not announced by any of these yet.
 */
const CONFERENCES = [
  { name: 'FOSDEM', where: 'Brussels', when: 'Late January', edition: '30 – 31 Jan 2027, ULB Solbosch', funding: 'Free, no registration. No travel fund: the cost is the flight and a hostel.', link: 'https://fosdem.org/2027/' },
  { name: 'DevConf.IN', where: 'Pune', when: 'February', edition: '26 – 27 Feb 2027, MIT WPU', funding: 'Free to attend, run by Red Hat. The nearest big one to campus; no travel grants.', link: 'https://www.devconf.info/in/' },
  { name: 'FOSSASIA Summit', where: 'Bangkok', when: 'March', edition: '7 – 9 Mar 2027, True Digital Park', funding: 'Community Day on 7 March is free. Top contributors to FOSSASIA’s Codeheat contest get travel funding to speak.', link: 'https://eventyay.com/fossasia/summit2027/' },
  { name: 'KubeCon + CloudNativeCon Europe', where: 'Barcelona', when: 'March', edition: '15 – 18 Mar 2027, Fira Gran Via', funding: 'Dan Kohn scholarship: free all-access pass, apply by 5 Feb 2027. Travel is a separate LF Travel Fund request.', link: 'https://events.linuxfoundation.org/kubecon-cloudnativecon-europe/' },
  { name: 'SCaLE 24x', where: 'Pasadena', when: 'April', edition: '1 – 4 Apr 2027, Pasadena Convention Center', funding: 'Ticketed, no travel fund. Worth it only if you are already in the US.', link: 'https://www.socallinuxexpo.org/scale/24x' },
  { name: 'PyCon US', where: 'Long Beach', when: 'May', edition: '12 – 18 May 2027 (talks 14 – 16 May, sprints 17 – 18)', funding: 'Need-based travel grants cover ticket, travel and stay; apply 8 Dec 2026 – 19 Feb 2027.', link: 'https://us.pycon.org/2027/' },
  { name: 'openSUSE Conference', where: 'Prague', when: 'June', edition: '11 – 13 Jun 2027', funding: 'Free. The openSUSE Travel Support Program reimburses speakers and contributors; apply before the event.', link: 'https://events.opensuse.org' },
  { name: 'GUADEC', where: 'Linköping, Sweden', when: 'July', edition: '15 – 20 Jul 2027, hybrid', funding: 'GNOME Foundation travel sponsorship for contributors; ask the travel committee early, earlier still if you need a visa.', link: 'https://events.gnome.org' },
  { name: 'Open Nexus India', where: 'Bengaluru', when: 'September', edition: '9 – 10 Sep 2027: KubeCon + CloudNativeCon India, Open Source Summit India, PyTorch Conference and AGNTSummit under one roof', funding: 'LF diversity and need-based registration scholarships (Dan Kohn for KubeCon). No flight needed from campus.', link: 'https://events.linuxfoundation.org/open-nexus-india/' },
  { name: 'IndiaFOSS', where: 'Bengaluru', when: 'September', edition: '2027 dates not announced (2026 was 26 – 27 Sep)', funding: 'Community-run by FOSS United with a low ticket price; volunteering gets you in free.', link: 'https://indiafoss.net' },
  { name: 'PyCon India', where: 'India', when: 'September / October', edition: '2027 host and dates not announced', funding: 'Need-based travel grant (2025: a round-trip 3AC train fare) and ticket scholarships; apply when the call opens.', link: 'https://in.pycon.org' },
  { name: 'Akademy', where: 'Europe', when: 'June – October', edition: '2027 host and dates not announced', funding: 'KDE e.V. travel support for contributors; the deadline falls about two months before the event.', link: 'https://akademy.kde.org' },
  { name: 'openSUSE.Asia Summit', where: 'Asia', when: 'October', edition: '2027 host not yet chosen (2026 was Yogyakarta)', funding: 'Call for speakers opens around April on events.opensuse.org; accepted speakers can apply to the Travel Support Program.', link: 'https://events.opensuse.org' },
  { name: 'All Things Open', where: 'Raleigh', when: 'October', edition: '17 – 19 Oct 2027, Atlantic Union Bank Convention Center', funding: 'Ticketed; student rates are published closer to the date. No travel fund.', link: 'https://2027.allthingsopen.org/' },
];

export default async function ProgramsPage() {
  const [achievers, stored] = await Promise.all([getAchieversKV(), getDeadlineChips()]);
  // Each programme's timeline is its stored chips; one with none stored yet
  // falls back to the chips in code, so a new programme is never blank.
  const programs = PROGRAMS.map((p) => {
    const own = chipsFor(p, stored);
    return { ...p, chips: own.length ? own : chipsFor(p, DEADLINES) };
  });
  const trackRecord = (names: string[]) => {
    const hits = achievers.flatMap((a) => (a.programs ?? []).filter((x) => names.includes(x.name.toLowerCase())));
    if (hits.length === 0) return 'No NST selection in the Wall of Fame yet.';
    const orgs = [...new Set(hits.map((x) => x.org?.trim()).filter((o): o is string => !!o))];
    return `${hits.length} NST ${hits.length === 1 ? 'selection' : 'selections'}${orgs.length ? ' — ' + orgs.join(' · ') : ''}.`;
  };

  return (
    <main className="min-h-screen bg-panel">
      {/* Hero */}
      <div className="relative overflow-hidden pt-14 pb-10 px-4">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="absolute top-0 left-1/4 w-[500px] h-[350px] rounded-full bg-brand-100/40 blur-[100px]" />
          <div className="absolute top-0 right-1/4 w-[400px] h-[300px] rounded-full bg-violet-600/7 blur-[100px]" />
        </div>

        <div className="relative max-w-6xl mx-auto text-center">
          <div className="flex justify-between items-center mb-6">
            <Link href="/" className="inline-flex items-center gap-2 text-ink-soft hover:text-ink-mid transition-colors text-sm">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 19l-7-7 7-7" />
              </svg>
              Home
            </Link>
            <Link href="/organizations" className="inline-flex items-center gap-2 text-sm font-[600] text-brand-600 hover:underline underline-offset-2">
              Explore organisations by programme →
            </Link>
          </div>

          <div className="inline-flex items-center gap-2 bg-panel border border-line rounded-full px-4 py-1.5 text-xs text-brand-600/70 mb-6">
            Paid · Mentored · Open source
          </div>
          <h1 className="text-5xl md:text-6xl font-[650] text-ink mb-4 tracking-tight">
            Paid Open Source <span className="text-violet-600">Programs</span>
          </h1>
          <p className="text-ink-soft text-lg max-w-2xl mx-auto leading-relaxed mb-6">
            Every programme here pays a stipend to work on real open source with a mentor. Each one shows its live
            status, a countdown to its next date and its full timeline, kept in step with the chips on the right.
          </p>

          <div className="flex justify-center mb-8">
            <NextUp programs={programs.map((p) => ({ id: p.id, short: p.short, chips: p.chips }))} />
          </div>

          <div className="flex flex-wrap gap-2 justify-center">
            {programs.map((p) => (
              <a key={p.id} href={`#${p.id}`} className={`text-xs px-3 py-1.5 rounded-full border transition-all ${p.bg} ${p.accent} ${p.color} hover:opacity-80`}>
                <span className={`inline-block w-1.5 h-1.5 rounded-full ${p.dot} mr-1.5 align-middle`} />
                {p.short}
              </a>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 pb-24 space-y-12">
        {/* Quick comparison */}
        <section>
          <h2 className="text-ink-soft text-xs font-[500] uppercase tracking-widest mb-4">At a glance</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {programs.map((p) => (
              <a key={p.id} href={`#${p.id}`} className={`block rounded-xl border ${p.accent} ${p.bg} p-4 hover:opacity-90`}>
                <div className={`font-[650] text-sm mb-2 ${p.color}`}>{p.short} <span className="text-ink-soft font-[450] text-xs">· {p.org}</span></div>
                <div className="space-y-1 text-xs text-ink-soft">
                  <div className="flex justify-between gap-3"><span className="shrink-0">Stipend</span><span className="text-right text-ink-mid">{p.stipend}</span></div>
                  <div className="flex justify-between gap-3"><span className="shrink-0">Length</span><span className="text-right text-ink-mid">{p.duration}</span></div>
                  <div className="flex justify-between gap-3"><span className="shrink-0">Time</span><span className="text-right text-ink-mid">{p.commitment}</span></div>
                </div>
                <ProgramCompact chips={p.chips} />
              </a>
            ))}
          </div>
          <p className="text-ink-soft text-xs mt-3">
            Dates marked <span className="text-warning-600 font-[600]">expected</span> or with ~ are estimated from last year because the
            organisers have not announced this year&apos;s yet; they are replaced as soon as they do.
          </p>
        </section>

        {programs.map((p) => (
          <section key={p.id} id={p.id} className="scroll-mt-24">
            <div className={`rounded-2xl border ${p.accent} ${p.bg} overflow-hidden`}>
              <div className="p-6">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`w-2 h-2 rounded-full ${p.dot}`} />
                      <span className={`text-xs font-[500] ${p.color} opacity-70`}>{p.org}</span>
                    </div>
                    <h2 className={`text-2xl font-[650] ${p.color}`}>{p.name}</h2>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {p.orgs && (
                      <Link href={p.orgs} className={`inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border ${p.accent} ${p.color} hover:opacity-80`}>
                        Organisations on the tracker →
                      </Link>
                    )}
                    <a href={p.link} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border ${p.accent} ${p.color} hover:opacity-80`}>
                      Official site ↗
                    </a>
                  </div>
                </div>
                <p className="text-ink-mid text-sm mt-4 leading-relaxed">{p.desc}</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-line border-t border-line">
                {[
                  { label: 'Stipend', value: p.stipend },
                  { label: 'Length', value: p.duration },
                  { label: 'Time commitment', value: p.commitment },
                  { label: 'Who can apply', value: p.eligibility },
                ].map((item) => (
                  <div key={item.label} className="bg-ground px-4 py-3">
                    <div className="text-ink-soft text-xs mb-1">{item.label}</div>
                    <div className="text-ink-mid text-xs font-[500] leading-snug">{item.value}</div>
                  </div>
                ))}
              </div>

              {p.chips.length === 0 ? (
                <div className="p-6 border-t border-line text-sm text-ink-soft">No dates published yet; check the official site.</div>
              ) : (
                p.chips.map((c) => <TrackTimeline key={c.id} chip={c} showTitle={p.chips.length > 1} />)
              )}

              <div className="grid sm:grid-cols-2 gap-6 p-6 border-t border-line">
                <div>
                  <div className={`text-xs font-[550] ${p.color} uppercase tracking-wide mb-3`}>How selection works</div>
                  <ol className="space-y-2">
                    {p.steps.map((step, i) => (
                      <li key={i} className="flex items-start gap-2.5 text-ink-mid text-sm">
                        <span className={`shrink-0 w-5 h-5 rounded-full border ${p.accent} ${p.color} text-[11px] font-[650] flex items-center justify-center`}>{i + 1}</span>
                        {step}
                      </li>
                    ))}
                  </ol>
                </div>
                <div>
                  <div className={`text-xs font-[550] ${p.color} uppercase tracking-wide mb-3`}>Tips to get selected</div>
                  <ul className="space-y-2">
                    {p.tips.map((tip, i) => (
                      <li key={i} className="flex items-start gap-2 text-ink-mid text-sm">
                        <span className={`${p.color} opacity-60 shrink-0`}>✓</span>
                        {tip}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-line bg-ground">
                <span className={`text-xs font-[550] ${p.color}`}>NST track record — </span>
                <span className="text-ink-soft text-xs">{trackRecord(p.hofNames)}</span>
              </div>
            </div>
          </section>
        ))}

        {/* Conferences */}
        <section id="conferences">
          <h2 className="text-ink-soft text-xs font-[500] uppercase tracking-widest mb-2">
            Conferences
          </h2>
          <p className="text-ink-soft text-sm mb-4">
            The 2027 editions, and how a student gets there without paying: most of these are free or fund travel for
            speakers and contributors, so the way in is usually a talk or a record of contributions. Students who spoke
            at one are listed in the{' '}
            <Link href="/achievers" className="underline underline-offset-2 hover:text-ink">Wall of Fame</Link>.
            No 2028 editions are announced yet; this list is updated as they are.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {CONFERENCES.map((c) => (
              <a
                key={c.name}
                href={c.link}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-xl border border-line bg-ground p-4 hover:border-brand-400 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-[650] text-sm text-ink">{c.name}</div>
                  {conferenceRecordLabel(achievers, c.name) && (
                    <span className="shrink-0 rounded-full bg-brand-100/60 text-brand-700 border border-brand-200 px-2 py-0.5 text-[11px] font-[550]" title="From the Wall of Fame">
                      {conferenceRecordLabel(achievers, c.name)}
                    </span>
                  )}
                </div>
                <div className="text-xs text-ink-soft mt-1">{c.where} · {c.when}</div>
                <div className="text-xs text-ink-mid mt-1">{c.edition}</div>
                <div className="text-xs text-ink-soft mt-2">
                  <span className="font-[550] text-ink-mid">Funding: </span>
                  {c.funding}
                </div>
              </a>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="rounded-2xl border border-line bg-ground p-8 text-center">
          <h2 className="text-xl font-[650] text-ink mb-2">Ready to start your journey?</h2>
          <p className="text-ink-soft text-sm mb-6">
            See who is contributing and learn how to get started.
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            <Link
              href="/contributors"
              className="px-5 py-2.5 rounded-xl bg-panel border border-line text-ink text-sm font-[500] hover:bg-panel-2 transition-all"
            >
              View Contributors
            </Link>
            <Link
              href="/achievers"
              className="px-5 py-2.5 rounded-xl bg-gold-0 border border-gold-100 text-gold-600 text-sm font-[500] hover:bg-gold-0 transition-all"
            >
              Wall of Fame
            </Link>
            <Link
              href="/get-started"
              className="px-5 py-2.5 rounded-xl bg-success-0 border border-success-100 text-success-600 text-sm font-[500] hover:bg-success-100 transition-all"
            >
              Get Started Guide
            </Link>
          </div>
          <p className="text-ink-soft text-xs mt-6">
            Stipends change by country and year, and expected dates are estimates — confirm on the official site before applying.
          </p>
        </section>
      </div>
    </main>
  );
}

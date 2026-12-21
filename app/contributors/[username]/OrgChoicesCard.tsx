import Link from 'next/link';
import type { OrgChoice } from '@/lib/org-choices-shared';

/** The organisations this person chose on the organisations page (at most five). Nothing when they chose none. */
export function OrgChoicesCard({ orgs }: { orgs: ReadonlyArray<OrgChoice> }) {
  if (!orgs.length) return null;
  return (
    <div className="mt-5 rounded-xl border border-line bg-panel px-4 py-3.5">
      <div className="text-[11.5px] font-[650] uppercase tracking-wider text-ink-soft">Organisations I am focusing on</div>
      <div className="mt-2 flex flex-wrap gap-2">
        {orgs.map((o) => (
          <Link key={o.login} href={`/organizations?q=${encodeURIComponent(o.name)}`} title={`See ${o.name} on the organisations page`}
            className="inline-flex items-center rounded-full border border-brand-100 bg-brand-500/10 text-brand-600 text-[12.5px] font-[600] px-3 py-1 hover:bg-brand-500/20 transition-colors">
            {o.name}
          </Link>
        ))}
      </div>
    </div>
  );
}

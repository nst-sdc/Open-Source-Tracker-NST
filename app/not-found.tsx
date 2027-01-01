import Link from 'next/link';
import { LogoMark } from './components/LogoMark';

export const metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center px-6 py-16 text-center">
      <LogoMark pet tilt={16} far={240} className="logo-mark-hero h-40 w-40 sm:h-48 sm:w-48" label="The tracker's eye, looking for the page" />
      <h1 className="mt-10 text-3xl font-[650] tracking-[-0.02em] text-ink sm:text-4xl">We looked everywhere.</h1>
      <p className="mt-3 text-base text-ink-mid">
        This page is not here. It may have moved, or the link may be wrong.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-600"
        >
          Go to the home page
        </Link>
        <Link
          href="/organizations"
          className="rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-panel-2"
        >
          Find an organisation
        </Link>
      </div>
    </main>
  );
}

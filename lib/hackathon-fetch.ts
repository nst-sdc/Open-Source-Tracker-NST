/**
 * lib/hackathon-fetch.ts — the three pages lib/hackathons.ts parses, fetched
 * politely: one browser-like User-Agent, a timeout, and null on any failure
 * so a scan step reports what it could not read instead of throwing.
 */
import { WMD } from './hackathons';

const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Macintosh) OpensourceTrackerNST/1.0', Accept: 'text/html' };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Three tries with a growing pause: the site throttles bursts of profile reads. */
async function page(path: string, timeoutMs = 30_000): Promise<string | null | 404> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(`${WMD}${path}`, { headers: HEADERS, cache: 'no-store', signal: ctl.signal });
      if (res.status === 404) return 404;
      if (res.ok) return await res.text();
    } catch {
      /* retry */
    } finally {
      clearTimeout(t);
    }
    await sleep(1500 * 2 ** attempt);
  }
  return null;
}

export const fetchHackathonIndex = () => page('/hackathons', 45_000);
export const fetchProjectsPage = (slug: string) => page(`/hackathons/${encodeURIComponent(slug)}/projects`, 90_000);
/** Solo challenges show winners at /projects and the full list at /projects/all. */
export const fetchAllProjectsPage = (slug: string) => page(`/hackathons/${encodeURIComponent(slug)}/projects/all`, 90_000);
export const fetchProfilePage = (slug: string) => page(`/${slug.split('/').map(encodeURIComponent).join('/')}`);

import { NextResponse } from 'next/server';
import { getDeadlineChips } from '@/lib/kv-deadlines';

export const dynamic = 'force-dynamic';

/** One store read per process every 30 s, however many pages ask. */
let memo: { at: number; body: unknown } | null = null;

/**
 * GET /api/deadlines: the programme chips for the postcard on every page.
 * Edited on the admin dashboard; the page falls back to the list in code.
 */
export async function GET() {
  if (!memo || Date.now() - memo.at > 30_000) {
    const chips = (await getDeadlineChips()).filter((d) => !d.hidden);
    memo = { at: Date.now(), body: { chips } };
  }
  return NextResponse.json(memo.body, { headers: { 'Cache-Control': 'public, max-age=30, s-maxage=60, stale-while-revalidate=300' } });
}

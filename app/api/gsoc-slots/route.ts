import { NextResponse } from 'next/server';
import { orgSlots } from '@/lib/gsoc-slots-data';

/**
 * GET /api/gsoc-slots?slug=numfocus
 *
 * Accepted projects per year for one GSoC organisation, split by repository
 * and, for an umbrella, by sub-organisation (data/gsoc-slots.json). The
 * organisation sheet reads it when it opens.
 */
export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get('slug') ?? '';
  const detail = orgSlots(slug);
  if (!detail) return NextResponse.json({ error: 'No slot history for this organisation' }, { status: 404 });
  return NextResponse.json(detail, { headers: { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' } });
}

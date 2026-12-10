import { NextResponse } from 'next/server';
import { orgSlots } from '@/lib/gsoc-slots-data';

/**
 * GET /api/gsoc-slots?slug=numfocus   (or slug=new-slug,old-slug)
 *
 * Accepted projects per year for one GSoC organisation, split by repository
 * and, for an umbrella, by sub-organisation (data/gsoc-slots.json). The
 * organisation sheet reads it when it opens.
 */
export async function GET(request: Request) {
  // Several slugs may be given, newest first (an organisation renamed on the GSoC site): the first one with a history answers.
  const slugs = (new URL(request.url).searchParams.get('slug') ?? '').split(',').slice(0, 12);
  const detail = slugs.map((s) => orgSlots(s.trim())).find((d) => d) ?? null;
  if (!detail) return NextResponse.json({ error: 'No slot history for this organisation' }, { status: 404 });
  return NextResponse.json(detail, { headers: { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' } });
}

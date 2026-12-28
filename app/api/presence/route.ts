import { getClientIp } from '@/lib/rate-limit';
import { isSameOrigin } from '@/lib/same-origin';
import { touchPresence } from '@/lib/presence';
import { isBot, visitorKey } from '@/lib/usage';

export const dynamic = 'force-dynamic';

const NONE = () => Response.json({ online: null, today: null }, { headers: { 'Cache-Control': 'no-store' } });

/**
 * POST /api/presence: a heartbeat from an open, visible tab (OnlineNow).
 * Marks the browser as online and answers with how many are. It never fails
 * loudly: a missing count just hides the counter.
 */
export async function POST(request: Request) {
  try {
    const userAgent = request.headers.get('user-agent') ?? '';
    if (isBot(userAgent) || !isSameOrigin(request)) return NONE();
    const raw = await request.text();
    if (raw.length > 200) return NONE();
    const body = (raw ? JSON.parse(raw) : {}) as { v?: unknown };
    const counts = await touchPresence(visitorKey(body.v, getClientIp(request), userAgent));
    if (!counts) return NONE();
    return Response.json(counts, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NONE();
  }
}

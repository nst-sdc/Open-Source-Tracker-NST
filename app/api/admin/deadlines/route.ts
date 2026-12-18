import { NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/admin-auth';
import { validateDeadline } from '@/lib/deadlines';
import { getDeadlineChips, getChipHistory, saveDeadlineChip, deleteDeadlineChip, undoLastChipSave } from '@/lib/kv-deadlines';
import { StoreUnavailableError } from '@/lib/kv';

export const dynamic = 'force-dynamic';

/**
 * GET    /api/admin/deadlines           every chip, hidden ones too, and the undo history.
 * POST   /api/admin/deadlines           add or replace one chip (body: the chip).
 * DELETE /api/admin/deadlines?id=x      remove a chip.
 * PUT    /api/admin/deadlines?undo=1    put back the list as it was before the last save.
 */
const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
const storeDown = (e: unknown) => {
  if (e instanceof StoreUnavailableError) return NextResponse.json({ error: 'The store is not answering right now; nothing was changed. Try again in a minute.' }, { status: 503 });
  throw e;
};

export async function GET() {
  if (!(await checkAdminAuth())) return unauthorized();
  const [chips, history] = await Promise.all([getDeadlineChips(), getChipHistory()]);
  return NextResponse.json({ chips, history: history.map(({ savedAt, chips: c }) => ({ savedAt, count: c.length })) });
}

export async function POST(request: Request) {
  if (!(await checkAdminAuth())) return unauthorized();
  const body = await request.json().catch(() => null);
  const checked = validateDeadline(body);
  if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 });
  try {
    if (!(await saveDeadlineChip(checked.deadline))) return NextResponse.json({ error: 'The store did not accept the chip.' }, { status: 503 });
  } catch (e) { return storeDown(e); }
  return NextResponse.json({ ok: true, chip: checked.deadline });
}

export async function DELETE(request: Request) {
  if (!(await checkAdminAuth())) return unauthorized();
  const id = new URL(request.url).searchParams.get('id') ?? '';
  try {
    const r = await deleteDeadlineChip(id);
    return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: 400 });
  } catch (e) { return storeDown(e); }
}

export async function PUT(request: Request) {
  if (!(await checkAdminAuth())) return unauthorized();
  if (new URL(request.url).searchParams.get('undo') !== '1') return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
  try {
    const r = await undoLastChipSave();
    return r.ok ? NextResponse.json(r) : NextResponse.json({ error: r.error }, { status: 400 });
  } catch (e) { return storeDown(e); }
}

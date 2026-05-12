// ─── GET / PATCH /api/leads/[id] ─────────────────────────────────
// Fetch a single lead (staff only) or update its status / assignee.

import { NextRequest, NextResponse } from 'next/server';
import { getAdmin } from '@/lib/firebase-admin';
import { leadUpdateSchema } from '@/lib/lead-schema';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function verifyStaff(req: NextRequest): Promise<
  { ok: true; uid: string; email: string | null; role: string; branchId: string | null }
  | { ok: false; status: number; body: { error: string } }
> {
  const authz = req.headers.get('authorization') ?? '';
  const m = authz.match(/^Bearer\s+(.+)$/i);
  if (!m) return { ok: false, status: 401, body: { error: 'missing_token' } };

  try {
    const { auth, db } = getAdmin();
    const decoded = await auth.verifyIdToken(m[1]);
    const staffSnap = await db.collection('staff').doc(decoded.uid).get();
    if (!staffSnap.exists) return { ok: false, status: 403, body: { error: 'not_staff' } };
    const data = staffSnap.data()!;
    return {
      ok: true,
      uid: decoded.uid,
      email: decoded.email ?? (typeof data.email === 'string' ? data.email : null),
      role: String(data.role ?? ''),
      branchId: typeof data.branchId === 'string' ? data.branchId : null,
    };
  } catch {
    return { ok: false, status: 401, body: { error: 'invalid_token' } };
  }
}

function canSeeBranch(staff: { role: string; branchId: string | null }, branchId: string): boolean {
  return staff.role === 'owner' || staff.branchId === branchId;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await verifyStaff(req);
  if (!auth.ok) return NextResponse.json(auth.body, { status: auth.status });

  const { db } = getAdmin();
  const snap = await db.collection('leads').doc(id).get();
  if (!snap.exists) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  const data = snap.data()!;
  if (!canSeeBranch(auth, String(data.branchId))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  return NextResponse.json({ id: snap.id, ...data });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await verifyStaff(req);
  if (!auth.ok) return NextResponse.json(auth.body, { status: auth.status });

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = leadUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_payload', issues: parsed.error.issues }, { status: 422 });
  }

  const { db } = getAdmin();
  const ref = db.collection('leads').doc(id);
  const snap = await ref.get();
  if (!snap.exists) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const before = snap.data()!;
  if (!canSeeBranch(auth, String(before.branchId))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  // ── Audit events ────────────────────────────────────────────────
  // Capture every meaningful change as a separate /events/{auto} doc
  // so the lead detail can render an activity rail and we have a
  // tamper-evident history for disputes / SLA conversations.
  const now = new Date();
  const events: Array<{ type: 'status' | 'assigned'; from: unknown; to: unknown; at: Date; byUid: string; byEmail: string | null }> = [];
  if (parsed.data.status !== undefined && parsed.data.status !== before.status) {
    events.push({
      type: 'status',
      from: before.status ?? null,
      to: parsed.data.status,
      at: now,
      byUid: auth.uid,
      byEmail: auth.email,
    });
  }
  if (parsed.data.assignedTo !== undefined && parsed.data.assignedTo !== (before.assignedTo ?? null)) {
    events.push({
      type: 'assigned',
      from: before.assignedTo ?? null,
      to: parsed.data.assignedTo,
      at: now,
      byUid: auth.uid,
      byEmail: auth.email,
    });
  }

  await ref.update({ ...parsed.data, updatedAt: now });
  if (events.length > 0) {
    const eventsCol = ref.collection('events');
    await Promise.all(events.map((e) => eventsCol.add(e)));
  }
  return NextResponse.json({ ok: true });
}

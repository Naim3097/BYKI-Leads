// ─── POST /api/leads/[id]/notes ──────────────────────────────────
// Add an internal note to a lead. Staff only, branch-scoped.

import { NextRequest, NextResponse } from 'next/server';
import { getAdmin } from '@/lib/firebase-admin';
import { leadNoteSchema } from '@/lib/lead-schema';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const authz = req.headers.get('authorization') ?? '';
  const m = authz.match(/^Bearer\s+(.+)$/i);
  if (!m) return NextResponse.json({ error: 'missing_token' }, { status: 401 });

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = leadNoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_payload', issues: parsed.error.issues }, { status: 422 });
  }

  try {
    const { auth, db } = getAdmin();
    const decoded = await auth.verifyIdToken(m[1]);
    const staffSnap = await db.collection('staff').doc(decoded.uid).get();
    if (!staffSnap.exists) return NextResponse.json({ error: 'not_staff' }, { status: 403 });
    const staff = staffSnap.data()!;

    const leadSnap = await db.collection('leads').doc(id).get();
    if (!leadSnap.exists) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    const branchId = String(leadSnap.data()!.branchId);
    if (staff.role !== 'owner' && staff.branchId !== branchId) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    }

    await db.collection('leads').doc(id).collection('notes').add({
      text: parsed.data.text,
      by: decoded.uid,
      byEmail: decoded.email ?? null,
      at: new Date(),
    });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    console.error('[notes:POST]', err);
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }
}

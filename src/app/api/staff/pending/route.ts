// ─── Pending sign-ups (owner-only) ──────────────────────────────────
// Lists Firebase Auth users that don't yet have a /staff/{uid} document.
// Used by the Staff dashboard to approve & assign roles in one click.

import { NextRequest, NextResponse } from 'next/server';
import { getAdmin } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function verifyOwner(req: NextRequest): Promise<
  { ok: true; uid: string } | { ok: false; status: number; body: { error: string } }
> {
  const authz = req.headers.get('authorization') ?? '';
  const m = authz.match(/^Bearer\s+(.+)$/i);
  if (!m) return { ok: false, status: 401, body: { error: 'missing_token' } };
  try {
    const { auth, db } = getAdmin();
    const decoded = await auth.verifyIdToken(m[1]);
    const staff = await db.collection('staff').doc(decoded.uid).get();
    if (!staff.exists) return { ok: false, status: 403, body: { error: 'not_staff' } };
    if (staff.data()?.role !== 'owner') {
      return { ok: false, status: 403, body: { error: 'owners_only' } };
    }
    return { ok: true, uid: decoded.uid };
  } catch {
    return { ok: false, status: 401, body: { error: 'invalid_token' } };
  }
}

export async function GET(req: NextRequest) {
  const gate = await verifyOwner(req);
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });

  const { auth, db } = getAdmin();

  // Pull all auth users (max 1000 — fine for SMB) and all staff uids.
  const [list, staffSnap] = await Promise.all([
    auth.listUsers(1000),
    db.collection('staff').get(),
  ]);
  const staffUids = new Set(staffSnap.docs.map((d) => d.id));

  const pending = list.users
    .filter((u) => !staffUids.has(u.uid))
    .map((u) => ({
      uid: u.uid,
      email: u.email ?? null,
      displayName: u.displayName ?? null,
      photoURL: u.photoURL ?? null,
      providers: u.providerData.map((p) => p.providerId),
      createdAt: u.metadata.creationTime ?? null,
      lastSignInAt: u.metadata.lastSignInTime ?? null,
    }))
    .sort((a, b) => (b.lastSignInAt ?? '').localeCompare(a.lastSignInAt ?? ''));

  return NextResponse.json({ pending });
}

// Approve a pending sign-up by creating their /staff/{uid} doc.
export async function POST(req: NextRequest) {
  const gate = await verifyOwner(req);
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });

  let body: { uid?: string; role?: string; branchId?: string | null } = {};
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const { uid, role, branchId } = body;
  if (!uid || typeof uid !== 'string') {
    return NextResponse.json({ error: 'missing_uid' }, { status: 422 });
  }
  if (role !== 'owner' && role !== 'branch-user') {
    return NextResponse.json({ error: 'invalid_role' }, { status: 422 });
  }
  if (role !== 'owner' && (!branchId || typeof branchId !== 'string')) {
    return NextResponse.json({ error: 'branch_required' }, { status: 422 });
  }

  const { auth, db } = getAdmin();
  let userRecord;
  try {
    userRecord = await auth.getUser(uid);
  } catch {
    return NextResponse.json({ error: 'user_not_found' }, { status: 404 });
  }

  await db.collection('staff').doc(uid).set({
    email: userRecord.email ?? null,
    name: userRecord.displayName ?? null,
    role,
    branchId: role === 'owner' ? null : branchId,
    approvedBy: gate.uid,
    approvedAt: new Date(),
  }, { merge: true });

  return NextResponse.json({ ok: true });
}

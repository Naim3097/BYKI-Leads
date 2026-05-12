'use client';

import { useCallback, useEffect, useState } from 'react';
import { collection, onSnapshot, doc, setDoc, deleteDoc } from 'firebase/firestore';
import { db, auth } from '@/lib/firebase';
import { useAuthStore } from '@/stores/auth-store';
import { BRANCHES } from '@/lib/branches';
import type { StaffRole } from '@/stores/auth-store';

interface StaffRow {
  uid: string;
  email: string | null;
  name: string | null;
  role: StaffRole;
  branchId: string | null;
}

interface PendingUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  providers: string[];
  createdAt: string | null;
  lastSignInAt: string | null;
}

async function authedFetch(url: string, init: RequestInit = {}): Promise<Response> {
  if (!auth?.currentUser) throw new Error('Not signed in');
  const token = await auth.currentUser.getIdToken();
  return fetch(url, {
    ...init,
    headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
}

const ROLE_LABEL: Record<StaffRole, string> = {
  'owner': 'Owner',
  'branch-user': 'Branch',
};

export default function StaffPage() {
  const { staff } = useAuthStore();
  const [rows, setRows] = useState<StaffRow[]>([]);
  const [pending, setPending] = useState<PendingUser[]>([]);
  const [loadingPending, setLoadingPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshPending = useCallback(async () => {
    if (staff?.role !== 'owner') return;
    setLoadingPending(true);
    try {
      const res = await authedFetch('/api/staff/pending');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { pending: PendingUser[] };
      setPending(data.pending);
    } catch (e) {
      console.error('[pending]', e);
      setError('Failed to load pending sign-ups.');
    } finally {
      setLoadingPending(false);
    }
  }, [staff]);

  useEffect(() => {
    if (!db || staff?.role !== 'owner') return;
    const unsub = onSnapshot(
      collection(db, 'staff'),
      (snap) => setRows(snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<StaffRow, 'uid'>) }))),
      (err) => setError(err.message),
    );
    return () => unsub();
  }, [staff]);

  useEffect(() => { refreshPending(); }, [refreshPending]);

  if (staff?.role !== 'owner') {
    return (
      <div className="px-6 py-12 text-center text-[13px] text-[var(--fg-muted)]">Owners only.</div>
    );
  }

  const updateRow = async (uid: string, patch: Partial<StaffRow>) => {
    if (!db) return;
    await setDoc(doc(db, 'staff', uid), patch, { merge: true });
  };

  const removeRow = async (uid: string) => {
    if (!db) return;
    if (!confirm('Remove this staff member from the dashboard? Their auth account is NOT deleted.')) return;
    await deleteDoc(doc(db, 'staff', uid));
    refreshPending();
  };

  return (
    <div className="flex flex-col">
      <header className="border-b border-[var(--border)] bg-[var(--bg-raised)] px-6 py-5 flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1>Team &amp; access</h1>
          <p className="text-[13px] text-[var(--fg-muted)] mt-0.5">Approve new sign-ins and manage branch roles.</p>
        </div>
        <button
          onClick={refreshPending}
          disabled={loadingPending}
          className="btn-ghost btn-sm"
        >
          {loadingPending ? 'Refreshing…' : 'Refresh pending'}
        </button>
      </header>

      <div className="px-6 py-5 space-y-5">
        {error && (
          <div className="surface-flat border-[color:var(--danger-soft)] bg-[var(--danger-soft)] text-[var(--danger-text)] text-[13px] p-3">
            {error}
          </div>
        )}

        {/* ── Pending sign-ups ───────────────── */}
        <section className="surface">
          <header className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
            <div>
              <h2>Pending sign-ups</h2>
              <p className="text-[12px] text-[var(--fg-muted)] mt-0.5">
                Users who signed in but haven&apos;t been assigned a role yet.
              </p>
            </div>
            <span className="tag">
              <span className="tag-dot" style={{ background: pending.length > 0 ? 'var(--warning)' : 'var(--fg-dim)' }} />
              {pending.length} waiting
            </span>
          </header>
          {pending.length === 0 ? (
            <div className="py-8 text-center text-[12px] text-[var(--fg-dim)]">
              {loadingPending ? 'Loading…' : 'All caught up — no pending sign-ups.'}
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {pending.map((u) => <PendingRow key={u.uid} user={u} onApproved={refreshPending} />)}
            </ul>
          )}
        </section>

        {/* ── Active staff ────────────────────── */}
        <section className="surface overflow-hidden">
          <header className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
            <h2>Active staff</h2>
            <span className="text-[11px] text-[var(--fg-muted)] tabular">{rows.length} {rows.length === 1 ? 'member' : 'members'}</span>
          </header>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th className="w-[160px]">Role</th>
                  <th className="w-[220px]">Branch</th>
                  <th className="w-[60px]"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const initials = (r.email ?? '?').slice(0, 2).toUpperCase();
                  return (
                    <tr key={r.uid}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center text-[11px] font-bold border border-[var(--border)]">
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <div className="text-[13px] font-medium text-[var(--fg-strong)] truncate">{r.email ?? '—'}</div>
                            <div className="text-[10.5px] font-mono text-[var(--fg-dim)] truncate">{r.uid}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <select
                          value={r.role}
                          onChange={(e) => updateRow(r.uid, { role: e.target.value as StaffRole })}
                          className="input !h-7 !text-[12px]"
                        >
                          <option value="owner">{ROLE_LABEL.owner}</option>
                          <option value="branch-user">{ROLE_LABEL['branch-user']}</option>
                        </select>
                      </td>
                      <td>
                        <select
                          value={r.branchId ?? ''}
                          onChange={(e) => updateRow(r.uid, { branchId: e.target.value || null })}
                          disabled={r.role === 'owner'}
                          className="input !h-7 !text-[12px]"
                        >
                          <option value="">All branches</option>
                          {BRANCHES.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                        </select>
                      </td>
                      <td className="text-right">
                        <button
                          onClick={() => removeRow(r.uid)}
                          className="text-[12px] font-medium text-[var(--danger-text)] hover:underline"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-[12px] text-[var(--fg-dim)]">
                      No staff yet — approve a pending sign-up above or run the seed script.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

function PendingRow({ user, onApproved }: { user: PendingUser; onApproved: () => void }) {
  const [role, setRole] = useState<StaffRole>('branch-user');
  const [branchId, setBranchId] = useState<string>(BRANCHES[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const approve = async () => {
    setBusy(true);
    setErr(null);
    try {
      const res = await authedFetch('/api/staff/pending', {
        method: 'POST',
        body: JSON.stringify({ uid: user.uid, role, branchId: role === 'owner' ? null : branchId }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      onApproved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Approval failed');
    } finally {
      setBusy(false);
    }
  };

  const lastSeen = user.lastSignInAt ? new Date(user.lastSignInAt).toLocaleString('en-MY') : '—';

  return (
    <li className="px-4 py-3">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="w-8 h-8 rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center text-[12px] font-bold border border-[var(--border)] shrink-0">
          {(user.email ?? '?')[0].toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[13px] font-medium text-[var(--fg-strong)] truncate">
            {user.displayName ?? user.email ?? '(no email)'}
          </div>
          <div className="text-[11px] text-[var(--fg-muted)] truncate">
            {user.email} · last seen <span className="tabular">{lastSeen}</span>
          </div>
        </div>
        <select value={role} onChange={(e) => setRole(e.target.value as StaffRole)} className="input !h-7 !text-[12px] !w-auto">
          <option value="branch-user">{ROLE_LABEL['branch-user']}</option>
          <option value="owner">{ROLE_LABEL.owner}</option>
        </select>
        <select
          value={branchId}
          onChange={(e) => setBranchId(e.target.value)}
          disabled={role === 'owner'}
          className="input !h-7 !text-[12px] !w-auto"
        >
          {BRANCHES.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <button onClick={approve} disabled={busy} className="btn-primary btn-sm">
          {busy ? '…' : 'Approve'}
        </button>
      </div>
      {err && <div className="text-[12px] text-[var(--danger-text)] mt-2 pl-11">{err}</div>}
    </li>
  );
}

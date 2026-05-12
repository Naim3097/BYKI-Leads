'use client';

import { useEffect, useState, use } from 'react';
import Link from 'next/link';
import {
  doc, onSnapshot, collection, query, orderBy, Timestamp, getDocs,
} from 'firebase/firestore';
import { db, auth } from '@/lib/firebase';
import { LEAD_STATUSES, type LeadStatus } from '@/lib/lead-schema';
import { StatusPill, RiskPill, RiskDot, severityColor } from '@/components/status-pill';
import { getBranch } from '@/lib/branches';
import { useAuthStore } from '@/stores/auth-store';

interface LeadDoc {
  branchId: string;
  branchName: string;
  status: LeadStatus;
  assignedTo: string | null;
  customer: { name: string; phone: string; email: string | null; uid: string | null };
  vehicle: { make: string; model: string; year: number; plate: string | null; transmissionType: string };
  diagnosis: {
    overallScore: number;
    overallRiskTier: 'green' | 'yellow' | 'orange' | 'red';
    systems: Array<{ name: string; score: number; riskTier: 'green' | 'yellow' | 'orange' | 'red'; findings: string[] }>;
    dtcs: Array<{ code: string; description: string; source: string }>;
    diagnosticMatches: Array<{ severity: string; description: string; recommendation: string }>;
    rawReport: string;
  };
  preferredVisit: { date: string | null; timeSlot: string | null; notes: string | null };
  createdAt: Timestamp | string;
  routingMethod: string;
  whatsappOpened: boolean;
}

interface NoteDoc {
  id: string;
  text: string;
  byEmail: string | null;
  at: Timestamp | string;
}

interface EventDoc {
  id: string;
  type: 'status' | 'assigned';
  from: unknown;
  to: unknown;
  byEmail: string | null;
  at: Timestamp | string;
}

interface StaffOption {
  uid: string;
  email: string | null;
  name: string | null;
  role: string;
  branchId: string | null;
}

async function authedFetch(url: string, init: RequestInit = {}): Promise<Response> {
  if (!auth?.currentUser) throw new Error('Not signed in');
  const token = await auth.currentUser.getIdToken();
  return fetch(url, {
    ...init,
    headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
}

function scoreColor(s: number) {
  if (s >= 85) return 'var(--success-text)';
  if (s >= 70) return 'var(--warning-text)';
  if (s >= 50) return '#c2410c';
  return 'var(--danger-text)';
}

export default function LeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [lead, setLead] = useState<LeadDoc | null>(null);
  const [notes, setNotes] = useState<NoteDoc[]>([]);
  const [events, setEvents] = useState<EventDoc[]>([]);
  const [staffList, setStaffList] = useState<StaffOption[]>([]);
  const [noteText, setNoteText] = useState('');
  const [saving, setSaving] = useState(false);
  const currentStaff = useAuthStore((s) => s.staff);

  useEffect(() => {
    if (!db) return;
    const unsubLead = onSnapshot(doc(db, 'leads', id), (snap) => {
      if (snap.exists()) setLead(snap.data() as LeadDoc);
    });
    const unsubNotes = onSnapshot(
      query(collection(db, 'leads', id, 'notes'), orderBy('at', 'desc')),
      (snap) => setNotes(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NoteDoc, 'id'>) }))),
    );
    const unsubEvents = onSnapshot(
      query(collection(db, 'leads', id, 'events'), orderBy('at', 'desc')),
      (snap) => setEvents(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EventDoc, 'id'>) }))),
    );
    return () => { unsubLead(); unsubNotes(); unsubEvents(); };
  }, [id]);

  // Load assignable staff: owners see everyone; branch-user sees only their branch + owners.
  useEffect(() => {
    if (!db || !currentStaff || !lead) return;
    let cancelled = false;
    (async () => {
      try {
        const snap = await getDocs(collection(db, 'staff'));
        const all: StaffOption[] = snap.docs.map((d) => {
          const data = d.data() as { email?: string | null; name?: string | null; role?: string; branchId?: string | null };
          return {
            uid: d.id,
            email: data.email ?? null,
            name: data.name ?? null,
            role: String(data.role ?? ''),
            branchId: data.branchId ?? null,
          };
        });
        const filtered = all.filter((s) => s.role === 'owner' || s.branchId === lead.branchId);
        if (!cancelled) setStaffList(filtered);
      } catch (err) {
        console.warn('[lead] staff load failed', err);
      }
    })();
    return () => { cancelled = true; };
  }, [currentStaff, lead]);

  if (!lead) {
    return (
      <div className="px-6 py-12 text-center text-[13px] text-[var(--fg-muted)]">Loading lead…</div>
    );
  }

  const branch = getBranch(lead.branchId as never);
  const waLink = `https://wa.me/${branch?.phone ?? ''}?text=${encodeURIComponent(`Hi ${lead.customer.name}, this is ${branch?.name ?? 'the workshop'} regarding your BYKI scan.`)}`;
  const telLink = `tel:+${lead.customer.phone.replace(/\D/g, '')}`;

  const updateStatus = async (status: LeadStatus) => {
    setSaving(true);
    try {
      const res = await authedFetch(`/api/leads/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      if (!res.ok) console.error('Status update failed', await res.text());
    } finally { setSaving(false); }
  };

  const updateAssignee = async (assignedTo: string | null) => {
    setSaving(true);
    try {
      const res = await authedFetch(`/api/leads/${id}`, { method: 'PATCH', body: JSON.stringify({ assignedTo }) });
      if (!res.ok) console.error('Assignment update failed', await res.text());
    } finally { setSaving(false); }
  };

  const addNote = async () => {
    const text = noteText.trim();
    if (!text) return;
    setSaving(true);
    try {
      const res = await authedFetch(`/api/leads/${id}/notes`, { method: 'POST', body: JSON.stringify({ text }) });
      if (res.ok) setNoteText('');
    } finally { setSaving(false); }
  };

  const created = lead.createdAt instanceof Timestamp ? lead.createdAt.toDate() : new Date(lead.createdAt as string);
  const score = Math.round(lead.diagnosis.overallScore);

  return (
    <div className="flex flex-col">
      {/* ── Topbar (breadcrumb) ────────────────────── */}
      <header className="h-12 border-b border-[var(--border)] bg-[var(--bg-raised)] flex items-center px-6 sticky top-0 z-30">
        <nav className="flex items-center gap-1.5 text-[12.5px] text-[var(--fg-muted)] min-w-0">
          <Link href="/dashboard" className="hover:text-[var(--fg)] transition-colors">Inbox</Link>
          <span className="text-[var(--fg-faint)]">/</span>
          <span className="text-[var(--fg-strong)] font-medium truncate">{lead.customer.name}</span>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <a href={telLink} className="btn-ghost btn-sm">Call</a>
          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 h-7 px-3 rounded-md text-[12px] font-semibold text-white"
            style={{ background: '#25D366' }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2zm0 18.15c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.26 8.26 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24s8.24 3.7 8.24 8.24-3.7 8.24-8.24 8.24z"/></svg>
            WhatsApp
          </a>
        </div>
      </header>

      {/* ── Hero summary ───────────────────────────── */}
      <section className="border-b border-[var(--border)] bg-[var(--bg-raised)] px-6 py-5">
        <div className="flex items-start gap-6 flex-wrap">
          {/* Score tile */}
          <div className="surface-flat px-5 py-3 flex flex-col items-center min-w-[96px]">
            <div className="text-[10px] uppercase tracking-wider text-[var(--fg-muted)] font-semibold">Score</div>
            <div className="text-[32px] font-semibold tabular leading-none mt-1" style={{ color: scoreColor(score) }}>{score}</div>
            <div className="mt-2"><RiskPill tier={lead.diagnosis.overallRiskTier} /></div>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <StatusPill status={lead.status} />
              <span className="text-[11px] text-[var(--fg-dim)]">via {lead.routingMethod}</span>
            </div>
            <h1 className="mt-2">{lead.customer.name}</h1>
            <div className="text-[13px] text-[var(--fg-muted)] mt-1">
              {lead.vehicle.year} {lead.vehicle.make} {lead.vehicle.model}
              {lead.vehicle.plate && <span className="text-[var(--fg-dim)]"> · {lead.vehicle.plate}</span>}
              <span className="text-[var(--fg-dim)]"> · {lead.vehicle.transmissionType}</span>
            </div>
            <div className="text-[12px] text-[var(--fg-dim)] mt-1.5 flex items-center gap-2">
              <span>{lead.branchName}</span>
              <span className="text-[var(--fg-faint)]">·</span>
              <span className="tabular">{created.toLocaleString('en-MY')}</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Body: 2/3 + 1/3 ────────────────────────── */}
      <div className="px-6 py-5 grid lg:grid-cols-[1fr_320px] gap-5 items-start">
        {/* Primary column */}
        <div className="space-y-4 min-w-0">
          <section className="surface">
            <header className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
              <h2>Systems</h2>
              <span className="text-[11px] text-[var(--fg-muted)] tabular">{lead.diagnosis.systems.length} checked</span>
            </header>
            <div className="p-4">
              {lead.diagnosis.systems.length > 0 ? (
                <div className="grid sm:grid-cols-2 gap-2">
                  {lead.diagnosis.systems.map((s, i) => (
                    <div key={i} className="surface-flat p-3">
                      <div className="flex items-center gap-2">
                        <RiskDot tier={s.riskTier} />
                        <span className="text-[13px] font-medium text-[var(--fg-strong)] flex-1 truncate">{s.name}</span>
                        <span className="text-[13px] font-semibold tabular" style={{ color: scoreColor(s.score) }}>
                          {Math.round(s.score)}
                        </span>
                      </div>
                      {s.findings[0] && (
                        <div className="text-[12px] text-[var(--fg-muted)] mt-1.5 leading-relaxed">{s.findings[0]}</div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[12px] text-[var(--fg-dim)]">No system data captured.</div>
              )}
            </div>
          </section>

          {lead.diagnosis.dtcs.length > 0 && (
            <section className="surface">
              <header className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
                <h2>Fault codes</h2>
                <span className="text-[11px] text-[var(--fg-muted)] tabular">{lead.diagnosis.dtcs.length}</span>
              </header>
              <div className="p-4 flex flex-wrap gap-1.5">
                {lead.diagnosis.dtcs.map((d, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1.5 h-6 px-2 rounded text-[11px] font-mono font-semibold border"
                    style={{
                      background: 'var(--danger-soft)',
                      color: 'var(--danger-text)',
                      borderColor: '#fecaca',
                    }}
                    title={d.description}
                  >
                    {d.code}
                    <span className="text-[10px] opacity-70 font-normal uppercase">{d.source}</span>
                  </span>
                ))}
              </div>
            </section>
          )}

          {lead.diagnosis.diagnosticMatches.length > 0 && (
            <section className="surface">
              <header className="px-4 py-3 border-b border-[var(--border)]"><h2>Issues &amp; recommendations</h2></header>
              <ul className="divide-y divide-[var(--border-subtle)]">
                {lead.diagnosis.diagnosticMatches.map((d, i) => {
                  const c = severityColor(d.severity);
                  return (
                    <li key={i} className="px-4 py-3">
                      <div className="flex items-start gap-2.5">
                        <span
                          className="mt-0.5 inline-flex items-center h-[18px] px-1.5 rounded text-[10px] font-bold uppercase tracking-wide shrink-0"
                          style={{ background: `${c}14`, color: c, border: `1px solid ${c}33` }}
                        >
                          {d.severity}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="text-[13px] text-[var(--fg-strong)] leading-snug">{d.description}</div>
                          {d.recommendation && (
                            <div className="text-[12px] text-[var(--fg-muted)] mt-1.5 pl-3 border-l-2" style={{ borderColor: `${c}55` }}>
                              {d.recommendation}
                            </div>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {lead.diagnosis.rawReport && (
            <details className="surface">
              <summary className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
                <h2>Raw WhatsApp report</h2>
                <span className="text-[11px] text-[var(--fg-muted)]">click to expand</span>
              </summary>
              <pre className="p-4 text-[11.5px] text-[var(--fg-muted)] whitespace-pre-wrap font-mono leading-relaxed">
                {lead.diagnosis.rawReport}
              </pre>
            </details>
          )}
        </div>

        {/* Activity rail */}
        <aside className="space-y-4 lg:sticky lg:top-[68px]">
          <section className="surface">
            <header className="px-4 py-3 border-b border-[var(--border)]"><h2>Customer</h2></header>
            <div className="p-4 space-y-1.5 text-[13px]">
              <div className="font-medium text-[var(--fg-strong)]">{lead.customer.name}</div>
              <div className="text-[12px] text-mono text-[var(--fg-muted)]">{lead.customer.phone}</div>
              <div className="text-[12px] text-[var(--fg-muted)] truncate">{lead.customer.email ?? '—'}</div>
            </div>
          </section>

          <section className="surface">
            <header className="px-4 py-3 border-b border-[var(--border)]"><h2>Preferred visit</h2></header>
            <div className="p-4 text-[13px]">
              {lead.preferredVisit.date ? (
                <>
                  <div className="font-medium text-[var(--fg-strong)] tabular">{lead.preferredVisit.date}</div>
                  <div className="text-[12px] text-[var(--fg-muted)] capitalize mt-0.5">{lead.preferredVisit.timeSlot ?? '—'}</div>
                </>
              ) : (
                <div className="text-[12px] text-[var(--fg-dim)]">No preference given</div>
              )}
              {lead.preferredVisit.notes && (
                <div className="mt-3 text-[12px] text-[var(--fg-muted)] border-t border-[var(--border-subtle)] pt-3 leading-relaxed italic">
                  &ldquo;{lead.preferredVisit.notes}&rdquo;
                </div>
              )}
            </div>
          </section>

          <section className="surface">
            <header className="px-4 py-3 border-b border-[var(--border)]"><h2>Status</h2></header>
            <div className="p-4">
              <select
                value={lead.status}
                onChange={(e) => updateStatus(e.target.value as LeadStatus)}
                disabled={saving}
                className="input capitalize"
              >
                {LEAD_STATUSES.map((s) => <option key={s} value={s}>{s.replace('-', ' ')}</option>)}
              </select>
            </div>
          </section>

          <section className="surface">
            <header className="px-4 py-3 border-b border-[var(--border)]"><h2>Assignee</h2></header>
            <div className="p-4">
              <select
                value={lead.assignedTo ?? ''}
                onChange={(e) => updateAssignee(e.target.value || null)}
                disabled={saving}
                className="input"
              >
                <option value="">Unassigned</option>
                {staffList.map((s) => (
                  <option key={s.uid} value={s.uid}>
                    {(s.name ?? s.email ?? s.uid)}{s.role === 'owner' ? ' · owner' : ''}
                  </option>
                ))}
              </select>
              {lead.assignedTo && (() => {
                const a = staffList.find((s) => s.uid === lead.assignedTo);
                if (!a) return null;
                return (
                  <div className="text-[11.5px] text-[var(--fg-muted)] mt-2 truncate">
                    {a.email ?? a.uid}
                  </div>
                );
              })()}
            </div>
          </section>

          <section className="surface">
            <header className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
              <h2>Notes</h2>
              <span className="text-[11px] text-[var(--fg-muted)] tabular">{notes.length}</span>
            </header>
            <div className="p-4">
              <div className="flex gap-2 mb-3">
                <input
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') addNote(); }}
                  placeholder="Add a note…"
                  className="input"
                />
                <button onClick={addNote} disabled={saving || !noteText.trim()} className="btn-primary btn-sm shrink-0">
                  Add
                </button>
              </div>
              <div className="space-y-2 max-h-[320px] overflow-y-auto">
                {notes.length === 0 && <div className="text-[12px] text-[var(--fg-dim)]">No notes yet.</div>}
                {notes.map((n) => {
                  const at = n.at instanceof Timestamp ? n.at.toDate() : new Date(n.at as string);
                  return (
                    <div key={n.id} className="border-l-2 border-[var(--accent-soft)] pl-3 py-1">
                      <div className="text-[12.5px] text-[var(--fg)] leading-relaxed">{n.text}</div>
                      <div className="text-[10.5px] text-[var(--fg-dim)] mt-1 tabular">
                        {n.byEmail ?? 'staff'} · {at.toLocaleString('en-MY')}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="surface">
            <header className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
              <h2>Activity</h2>
              <span className="text-[11px] text-[var(--fg-muted)] tabular">{events.length}</span>
            </header>
            <div className="p-4">
              {events.length === 0 ? (
                <div className="text-[12px] text-[var(--fg-dim)]">No changes yet.</div>
              ) : (
                <ol className="space-y-2.5">
                  {events.map((e) => {
                    const at = e.at instanceof Timestamp ? e.at.toDate() : new Date(e.at as string);
                    const fmt = (v: unknown) => {
                      if (v === null || v === undefined || v === '') return 'unassigned';
                      if (typeof v === 'string') {
                        if (e.type === 'assigned') {
                          const m = staffList.find((s) => s.uid === v);
                          return m ? (m.name ?? m.email ?? v) : v.slice(0, 8);
                        }
                        return v.replace('-', ' ');
                      }
                      return String(v);
                    };
                    return (
                      <li key={e.id} className="flex gap-2.5 text-[12px]">
                        <span className="mt-1 w-1.5 h-1.5 rounded-full shrink-0" style={{ background: e.type === 'status' ? 'var(--accent)' : 'var(--fg-muted)' }} />
                        <div className="flex-1 min-w-0">
                          <div className="text-[var(--fg)] leading-snug">
                            <span className="font-medium text-[var(--fg-strong)] capitalize">{e.type === 'status' ? 'Status' : 'Assignee'}</span>
                            <span className="text-[var(--fg-muted)]"> changed </span>
                            <span className="capitalize">{fmt(e.from)}</span>
                            <span className="text-[var(--fg-muted)]"> &rarr; </span>
                            <span className="capitalize text-[var(--fg-strong)]">{fmt(e.to)}</span>
                          </div>
                          <div className="text-[10.5px] text-[var(--fg-dim)] mt-0.5 tabular">
                            {e.byEmail ?? 'staff'} &middot; {at.toLocaleString('en-MY')}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  collection, query, where, orderBy, limit, onSnapshot, getDocs, Timestamp,
  type QueryConstraint,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuthStore } from '@/stores/auth-store';
import { BRANCHES } from '@/lib/branches';
import { LEAD_STATUSES, type LeadStatus } from '@/lib/lead-schema';
import { StatusPill, RiskDot } from '@/components/status-pill';

// SLA: a NEW lead is considered "aging" if it has been sitting in the
// inbox for longer than this without any status change. Surfaces as a
// small amber/red dot next to the age in the inbox row.
const SLA_WARN_HOURS = 2;
const SLA_BREACH_HOURS = 6;

// Inbox pagination — initial page size and how much the "Load more" button
// adds. Firestore onSnapshot doesn't paginate naturally so we re-subscribe
// with a larger limit each time.
const PAGE_SIZE = 100;
const PAGE_MAX = 1000;

interface LeadRow {
  id: string;
  branchId: string;
  branchName: string;
  status: LeadStatus;
  customer: { name: string; phone: string; email: string | null };
  vehicle: { make: string; model: string; year: number; plate: string | null };
  diagnosis: { overallScore: number; overallRiskTier: 'green' | 'yellow' | 'orange' | 'red' };
  preferredVisit: { date: string | null; timeSlot: string | null };
  createdAt: Date;
}

interface ToastItem {
  id: string;
  customerName: string;
  branchName: string;
}

function tsToDate(v: unknown): Date {
  if (v instanceof Timestamp) return v.toDate();
  if (typeof v === 'string') return new Date(v);
  return new Date();
}

function formatRelative(d: Date): string {
  const sec = Math.round((Date.now() - d.getTime()) / 1000);
  if (sec < 60) return `${sec}s`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}

function scoreColor(s: number): string {
  if (s >= 85) return 'var(--success-text)';
  if (s >= 70) return 'var(--warning-text)';
  if (s >= 50) return '#c2410c';
  return 'var(--danger-text)';
}

export default function DashboardPage() {
  const { staff } = useAuthStore();
  const router = useRouter();

  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<LeadStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [pageLimit, setPageLimit] = useState<number>(PAGE_SIZE);
  const [serverHits, setServerHits] = useState<LeadRow[] | null>(null);
  const [searching, setSearching] = useState(false);
  const seenIdsRef = useRef<Set<string> | null>(null);
  const originalTitleRef = useRef<string>('');

  // Track tab title so we can restore it after the new-lead flash.
  useEffect(() => {
    if (typeof document !== 'undefined') {
      originalTitleRef.current = document.title || 'BYKI Leads';
    }
  }, []);

  // Auto-dismiss toasts after 6s.
  useEffect(() => {
    if (toasts.length === 0) return;
    const t = setTimeout(() => setToasts((prev) => prev.slice(1)), 6_000);
    return () => clearTimeout(t);
  }, [toasts]);

  useEffect(() => {
    if (!db || !staff) return;
    setError(null);
    setLoading(true);

    const effBranch = staff.role === 'owner'
      ? (branchFilter === 'all' ? null : branchFilter)
      : staff.branchId;

    const constraints: QueryConstraint[] = [
      ...(effBranch ? [where('branchId', '==', effBranch)] : []),
      ...(statusFilter !== 'all' ? [where('status', '==', statusFilter)] : []),
      orderBy('createdAt', 'desc'),
      limit(pageLimit),
    ];

    const q = query(collection(db, 'leads'), ...constraints);
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows: LeadRow[] = snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            branchId: x.branchId,
            branchName: x.branchName,
            status: x.status,
            customer: x.customer ?? {},
            vehicle: x.vehicle ?? {},
            diagnosis: x.diagnosis ?? { overallScore: 0, overallRiskTier: 'green' },
            preferredVisit: x.preferredVisit ?? { date: null, timeSlot: null },
            createdAt: tsToDate(x.createdAt),
          };
        });

        // First snapshot is "seed" — don't toast every existing lead.
        if (seenIdsRef.current === null) {
          seenIdsRef.current = new Set(rows.map((r) => r.id));
        } else {
          const fresh: LeadRow[] = [];
          for (const r of rows) {
            if (!seenIdsRef.current.has(r.id)) {
              seenIdsRef.current.add(r.id);
              // Only toast leads that arrived in the last 5 minutes — anything
              // older is almost certainly a filter-change re-fetch.
              if (Date.now() - r.createdAt.getTime() < 5 * 60_000) fresh.push(r);
            }
          }
          if (fresh.length > 0) {
            setToasts((prev) => [
              ...prev,
              ...fresh.map((r) => ({ id: r.id, customerName: r.customer.name, branchName: r.branchName })),
            ]);
            // Tab title flash so it grabs attention even when blurred
            if (typeof document !== 'undefined' && document.hidden) {
              document.title = `(${fresh.length}) New lead — ${originalTitleRef.current}`;
            }
          }
        }

        setLeads(rows);
        setLoading(false);
      },
      (err) => {
        console.error('[inbox] snapshot error', err);
        setError(
          err.code === 'failed-precondition'
            ? 'A Firestore index is required for this filter combination. Open the browser console (F12) and click the link in the error to create it — Firebase generates the index automatically.'
            : 'Failed to load leads.',
        );
        setLoading(false);
      },
    );
    // Reset seen-ids when the query changes so we don't false-positive on
    // leads that simply weren't in the previous filter scope.
    return () => {
      unsub();
      seenIdsRef.current = null;
    };
  }, [staff, branchFilter, statusFilter, pageLimit]);

  // Reset page size whenever filters change so we don't carry a huge limit
  // forward into a narrow scope.
  useEffect(() => { setPageLimit(PAGE_SIZE); }, [branchFilter, statusFilter]);

  // Restore tab title when window regains focus.
  useEffect(() => {
    function onVis() {
      if (typeof document !== 'undefined' && !document.hidden) {
        document.title = originalTitleRef.current || 'BYKI Leads';
      }
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVis);
      return () => document.removeEventListener('visibilitychange', onVis);
    }
  }, []);

  const branchOptions = useMemo(() => (staff?.role === 'owner' ? BRANCHES : []), [staff]);

  // Detect phone-like queries (≥7 digits) so we can run a server-side exact
  // match against `customer.phone` and surface leads outside the loaded page.
  const phoneQuery = useMemo(() => {
    const digits = search.replace(/[^0-9]/g, '');
    return digits.length >= 7 ? digits : null;
  }, [search]);

  // Server-side phone search. Debounced 350ms. Bypasses pageLimit by querying
  // the full collection scoped to branch (rules enforce branch-user scope).
  useEffect(() => {
    if (!db || !staff || !phoneQuery) {
      setServerHits(null);
      setSearching(false);
      return;
    }
    const fdb = db; // narrow for async closure
    setSearching(true);
    const handle = setTimeout(async () => {
      try {
        const effBranch = staff.role === 'owner'
          ? (branchFilter === 'all' ? null : branchFilter)
          : staff.branchId;
        const constraints: QueryConstraint[] = [
          where('customer.phone', '==', phoneQuery),
          ...(effBranch ? [where('branchId', '==', effBranch)] : []),
          limit(50),
        ];
        const snap = await getDocs(query(collection(fdb, 'leads'), ...constraints));
        setServerHits(snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            branchId: x.branchId,
            branchName: x.branchName,
            status: x.status,
            customer: x.customer ?? {},
            vehicle: x.vehicle ?? {},
            diagnosis: x.diagnosis ?? { overallScore: 0, overallRiskTier: 'green' },
            preferredVisit: x.preferredVisit ?? { date: null, timeSlot: null },
            createdAt: tsToDate(x.createdAt),
          };
        }));
      } catch (err) {
        console.error('[inbox] server phone search failed', err);
        setServerHits([]);
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => clearTimeout(handle);
  }, [staff, branchFilter, phoneQuery]);

  const filtered = useMemo(() => {
    // When a phone-like query is active, merge server hits with the loaded
    // page (server hits take precedence so they appear even if outside scope).
    if (phoneQuery && serverHits) {
      const seen = new Set<string>();
      const merged: LeadRow[] = [];
      for (const r of [...serverHits, ...leads]) {
        if (seen.has(r.id)) continue;
        if (r.customer.phone.replace(/[^0-9]/g, '').includes(phoneQuery)) {
          seen.add(r.id);
          merged.push(r);
        }
      }
      return merged;
    }
    if (!search.trim()) return leads;
    const q = search.toLowerCase();
    return leads.filter((l) =>
      l.customer.name.toLowerCase().includes(q)
      || l.customer.phone.includes(q)
      || `${l.vehicle.make} ${l.vehicle.model}`.toLowerCase().includes(q)
      || (l.vehicle.plate ?? '').toLowerCase().includes(q),
    );
  }, [leads, search, phoneQuery, serverHits]);

  function exportCsv() {
    const rows = filtered;
    const headers = ['id','createdAt','status','branch','customerName','phone','email','vehicle','plate','year','riskScore','riskTier','preferredDate','preferredTimeSlot'];
    const escape = (v: unknown) => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [headers.join(',')];
    for (const l of rows) {
      lines.push([
        l.id,
        l.createdAt.toISOString(),
        l.status,
        l.branchName,
        l.customer.name,
        l.customer.phone,
        l.customer.email ?? '',
        `${l.vehicle.make} ${l.vehicle.model}`,
        l.vehicle.plate ?? '',
        l.vehicle.year,
        l.diagnosis.overallScore,
        l.diagnosis.overallRiskTier,
        l.preferredVisit.date ?? '',
        l.preferredVisit.timeSlot ?? '',
      ].map(escape).join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const stamp = new Date().toISOString().slice(0, 10);
    a.download = `byki-leads-${stamp}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  const counts = useMemo(() => {
    const out: Record<string, number> = { all: leads.length };
    for (const s of LEAD_STATUSES) out[s] = 0;
    for (const l of leads) out[l.status] = (out[l.status] ?? 0) + 1;
    return out;
  }, [leads]);

  return (
    <div className="flex flex-col h-full">
      {/* ── Page header ────────────────────────────── */}
      <header className="border-b border-[var(--border)] bg-[var(--bg-raised)]">
        <div className="px-6 pt-5 pb-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1>Inbox</h1>
              <p className="text-[13px] text-[var(--fg-muted)] mt-0.5">
                {loading ? 'Loading leads…' : `${filtered.length} of ${leads.length} ${leads.length === 1 ? 'lead' : 'leads'}`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search leads…"
                className="input input-search w-[220px]"
              />
              <button
                type="button"
                onClick={exportCsv}
                disabled={filtered.length === 0}
                className="btn btn-ghost h-9 px-3 text-[12.5px]"
                title="Download current view as CSV"
              >
                Export CSV
              </button>
            </div>
          </div>
        </div>

        {/* Status filter tabs */}
        <div className="px-6 flex items-center gap-1 -mb-px overflow-x-auto">
          <FilterTab
            label="All"
            count={counts.all}
            active={statusFilter === 'all'}
            onClick={() => setStatusFilter('all')}
          />
          {LEAD_STATUSES.map((s) => (
            <FilterTab
              key={s}
              label={s.charAt(0).toUpperCase() + s.slice(1).replace('-', ' ')}
              count={counts[s] ?? 0}
              active={statusFilter === s}
              onClick={() => setStatusFilter(s)}
            />
          ))}
          {staff?.role === 'owner' && (
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="input ml-auto !h-7 !w-auto !text-[12px] mb-1.5"
            >
              <option value="all">All branches</option>
              {branchOptions.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          )}
        </div>
      </header>

      {/* ── Body ───────────────────────────────────── */}
      <div className="px-6 py-5 flex-1">
        {error && (
          <div className="surface-flat border-[color:var(--danger-soft)] bg-[var(--danger-soft)] text-[var(--danger-text)] text-[13px] p-3 mb-4">
            {error}
          </div>
        )}

        {!loading && filtered.length === 0 && !error && (
          <div className="surface p-16 text-center">
            <h3>No leads match your filters</h3>
            <p className="text-[13px] text-[var(--fg-muted)] mt-1">
              {leads.length === 0
                ? 'New BYKI scans will appear here in real time.'
                : 'Try clearing the search or switching to All.'}
            </p>
          </div>
        )}

        {filtered.length > 0 && (
          <div className="surface overflow-hidden">
            <table className="table table-clickable">
              <thead>
                <tr>
                  <th className="w-[64px]">Score</th>
                  <th>Customer</th>
                  <th>Vehicle</th>
                  <th className="w-[140px]">Status</th>
                  {staff?.role === 'owner' && <th className="w-[180px]">Branch</th>}
                  <th className="w-[120px]">Visit</th>
                  <th className="w-[56px]">Age</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((l) => (
                  <tr key={l.id} onClick={() => router.push(`/dashboard/leads/${l.id}` as `/${string}`)}>
                    <td>
                      <div className="flex items-center gap-2">
                        <RiskDot tier={l.diagnosis.overallRiskTier} />
                        <span
                          className="text-[13px] font-semibold tabular"
                          style={{ color: scoreColor(l.diagnosis.overallScore) }}
                        >
                          {Math.round(l.diagnosis.overallScore)}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="text-[13px] font-medium text-[var(--fg-strong)]">{l.customer.name}</div>
                      <div className="text-[11px] text-[var(--fg-muted)] text-mono">{l.customer.phone}</div>
                    </td>
                    <td>
                      <div className="text-[13px] text-[var(--fg)]">
                        {l.vehicle.year} {l.vehicle.make} {l.vehicle.model}
                      </div>
                      <div className="text-[11px] text-[var(--fg-muted)] text-mono">
                        {l.vehicle.plate ?? '—'}
                      </div>
                    </td>
                    <td>
                      <StatusPill status={l.status} />
                    </td>
                    {staff?.role === 'owner' && (
                      <td>
                        <div className="text-[12px] text-[var(--fg)] truncate">{l.branchName}</div>
                      </td>
                    )}
                    <td>
                      {l.preferredVisit.date ? (
                        <div>
                          <div className="text-[12px] text-[var(--fg)] tabular">{l.preferredVisit.date}</div>
                          <div className="text-[11px] text-[var(--fg-muted)] capitalize">{l.preferredVisit.timeSlot ?? ''}</div>
                        </div>
                      ) : (
                        <span className="text-[12px] text-[var(--fg-dim)]">—</span>
                      )}
                    </td>
                    <td className="text-[12px] text-[var(--fg-muted)] tabular">
                      {(() => {
                        const ageH = (Date.now() - l.createdAt.getTime()) / 3_600_000;
                        const breach = l.status === 'new' && ageH >= SLA_BREACH_HOURS;
                        const warn = l.status === 'new' && !breach && ageH >= SLA_WARN_HOURS;
                        const dotColor = breach ? 'var(--danger-text)' : warn ? 'var(--warning-text)' : null;
                        return (
                          <span className="inline-flex items-center gap-1.5">
                            {dotColor && (
                              <span
                                className="inline-block w-1.5 h-1.5 rounded-full"
                                style={{ background: dotColor }}
                                title={breach ? `New for ${ageH.toFixed(1)}h — SLA breached` : `New for ${ageH.toFixed(1)}h — aging`}
                              />
                            )}
                            <span className={breach ? 'text-[var(--danger-text)] font-medium' : ''}>
                              {formatRelative(l.createdAt)}
                            </span>
                          </span>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!phoneQuery && leads.length >= pageLimit && pageLimit < PAGE_MAX && (
              <div className="px-4 py-3 border-t border-[var(--border)] flex items-center justify-between">
                <div className="text-[11.5px] text-[var(--fg-muted)] tabular">
                  Showing {leads.length} · page size {pageLimit}
                </div>
                <button
                  type="button"
                  onClick={() => setPageLimit((n) => Math.min(n + PAGE_SIZE, PAGE_MAX))}
                  className="btn btn-ghost h-7 px-3 text-[11.5px]"
                >
                  Load {Math.min(PAGE_SIZE, PAGE_MAX - pageLimit)} more
                </button>
              </div>
            )}
            {phoneQuery && (
              <div className="px-4 py-2 border-t border-[var(--border)] text-[11.5px] text-[var(--fg-muted)] tabular">
                {searching
                  ? 'Searching all leads by phone…'
                  : `Phone search "${phoneQuery}" · ${serverHits?.length ?? 0} match${serverHits?.length === 1 ? '' : 'es'} across full inbox`}
              </div>
            )}
          </div>
        )}
      </div>

      {/* New-lead toasts */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none">
          {toasts.map((t) => (
            <button
              key={t.id}
              onClick={() => { router.push(`/dashboard/leads/${t.id}`); setToasts((p) => p.filter((x) => x.id !== t.id)); }}
              className="pointer-events-auto surface-flat border border-[var(--border)] shadow-lg px-3.5 py-2.5 flex items-center gap-3 text-left hover:border-[var(--accent)] transition-colors max-w-[320px]"
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: 'var(--accent)' }} />
              <div className="flex-1 min-w-0">
                <div className="text-[12.5px] font-semibold text-[var(--fg-strong)]">New lead — {t.customerName}</div>
                <div className="text-[11px] text-[var(--fg-muted)] truncate">{t.branchName} &middot; click to open</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function FilterTab({
  label, count, active, onClick,
}: { label: string; count: number; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`relative px-3 h-9 inline-flex items-center gap-1.5 text-[12.5px] font-medium transition-colors border-b-2 ${
        active
          ? 'text-[var(--fg-strong)] border-[var(--accent)]'
          : 'text-[var(--fg-muted)] hover:text-[var(--fg)] border-transparent'
      }`}
    >
      <span>{label}</span>
      <span className={`text-[11px] px-1.5 h-[18px] inline-flex items-center rounded tabular ${
        active ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]' : 'bg-[var(--bg-subtle)] text-[var(--fg-muted)]'
      }`}>
        {count}
      </span>
    </button>
  );
}

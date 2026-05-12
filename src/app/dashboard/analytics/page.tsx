'use client';

import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuthStore } from '@/stores/auth-store';
import { BRANCHES } from '@/lib/branches';
import { LEAD_STATUSES, type LeadStatus } from '@/lib/lead-schema';

interface Row { branchId: string; status: LeadStatus; createdAt: Date }

function tsToDate(v: unknown): Date {
  if (v instanceof Timestamp) return v.toDate();
  if (typeof v === 'string') return new Date(v);
  return new Date();
}

const DAY = 86_400_000;

/* ─── Sparkline (compact 7-day inline trend) ──────── */
function Sparkline({ values, color = 'var(--accent)' }: { values: number[]; color?: string }) {
  const w = 100, h = 28, pad = 1;
  const max = Math.max(...values, 1);
  const step = (w - pad * 2) / Math.max(values.length - 1, 1);
  const points = values.map((v, i) => {
    const x = pad + i * step;
    const y = h - pad - (v / max) * (h - pad * 2);
    return [x, y] as const;
  });
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0]},${p[1]}`).join(' ');
  const area = `${path} L${points.at(-1)![0]},${h} L${points[0][0]},${h} Z`;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
      <path d={area} fill={color} fillOpacity="0.08" />
      <path d={path} fill="none" stroke={color} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      {points.map((p, i) => i === points.length - 1 && (
        <circle key={i} cx={p[0]} cy={p[1]} r="2" fill={color} />
      ))}
    </svg>
  );
}

export default function AnalyticsPage() {
  const { staff } = useAuthStore();
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    if (!db || !staff) return;
    const constraints = staff.role === 'owner' ? [] : [where('branchId', '==', staff.branchId)];
    const unsub = onSnapshot(query(collection(db, 'leads'), ...constraints), (snap) => {
      setRows(snap.docs.map((d) => {
        const x = d.data();
        return { branchId: x.branchId, status: x.status, createdAt: tsToDate(x.createdAt) };
      }));
    });
    return () => unsub();
  }, [staff]);

  const stats = useMemo(() => {
    const now = Date.now();
    const inLast = (days: number, offset = 0) =>
      rows.filter((r) => {
        const age = now - r.createdAt.getTime();
        return age >= offset * DAY && age < (offset + days) * DAY;
      });

    const last7 = inLast(7);
    const prev7 = inLast(7, 7);
    const last30 = inLast(30);
    const prev30 = inLast(30, 30);

    // 7-day daily series (oldest → newest)
    const series7: number[] = [];
    for (let i = 6; i >= 0; i--) {
      const start = now - (i + 1) * DAY;
      const end = now - i * DAY;
      series7.push(rows.filter((r) => {
        const t = r.createdAt.getTime();
        return t >= start && t < end;
      }).length);
    }

    const conversionLast30 = last30.length === 0 ? 0
      : Math.round((last30.filter((r) => r.status === 'completed').length / last30.length) * 100);
    const conversionPrev30 = prev30.length === 0 ? 0
      : Math.round((prev30.filter((r) => r.status === 'completed').length / prev30.length) * 100);

    return {
      total: rows.length,
      last7: last7.length, prev7: prev7.length,
      last30: last30.length, prev30: prev30.length,
      conversionLast30, conversionPrev30,
      series7,
    };
  }, [rows]);

  const branches = staff?.role === 'owner' ? BRANCHES : BRANCHES.filter((b) => b.id === staff?.branchId);

  return (
    <div className="flex flex-col">
      <header className="border-b border-[var(--border)] bg-[var(--bg-raised)] px-6 py-5">
        <h1>Analytics</h1>
        <p className="text-[13px] text-[var(--fg-muted)] mt-0.5">Lead volume across branches and statuses.</p>
      </header>

      <div className="px-6 py-5 space-y-5">
        {/* ── Stat cards ────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label="Total leads" value={stats.total} suffix="all-time" />
          <Stat
            label="Last 30 days"
            value={stats.last30}
            delta={pctDelta(stats.last30, stats.prev30)}
            sparkline={stats.series7}
          />
          <Stat
            label="Last 7 days"
            value={stats.last7}
            delta={pctDelta(stats.last7, stats.prev7)}
            sparkline={stats.series7}
          />
          <Stat
            label="Conversion rate"
            value={stats.conversionLast30}
            unit="%"
            delta={ppDelta(stats.conversionLast30, stats.conversionPrev30)}
          />
        </div>

        {/* ── Status × Branch ───────────────────── */}
        <section className="surface overflow-hidden">
          <header className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
            <h2>Status by branch</h2>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--fg-muted)]">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] status-dot" />
              Live
            </span>
          </header>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th className="text-left pr-8">Branch</th>
                  {LEAD_STATUSES.map((s) => (
                    <th key={s} className="text-center whitespace-nowrap px-3">{s.replace('-', ' ')}</th>
                  ))}
                  <th className="text-center whitespace-nowrap px-3">Total</th>
                </tr>
              </thead>
              <tbody>
                {branches.map((b) => {
                  const branchRows = rows.filter((r) => r.branchId === b.id);
                  return (
                    <tr key={b.id}>
                      <td className="font-medium text-[var(--fg-strong)] pr-8">{b.name}</td>
                      {LEAD_STATUSES.map((s) => {
                        const n = branchRows.filter((r) => r.status === s).length;
                        return (
                          <td key={s} className="text-center tabular text-[var(--fg)] px-3">
                            {n > 0 ? n : <span className="text-[var(--fg-faint)]">0</span>}
                          </td>
                        );
                      })}
                      <td className="text-center tabular font-semibold text-[var(--fg-strong)] px-3">{branchRows.length}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

function pctDelta(curr: number, prev: number): number | null {
  if (prev === 0) return curr === 0 ? 0 : null;
  return Math.round(((curr - prev) / prev) * 100);
}
function ppDelta(curr: number, prev: number): number | null {
  return Math.round(curr - prev);
}

function Stat({
  label, value, delta = null, sparkline, unit = '', suffix,
}: {
  label: string;
  value: number;
  delta?: number | null;
  sparkline?: number[];
  unit?: string;
  suffix?: string;
}) {
  const positive = delta != null && delta > 0;
  const negative = delta != null && delta < 0;
  return (
    <div className="surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] uppercase tracking-wider text-[var(--fg-muted)] font-semibold">{label}</div>
          <div className="text-[26px] font-semibold tabular leading-none mt-2 text-[var(--fg-strong)]">
            {value}{unit}
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11.5px]">
            {delta == null ? (
              <span className="text-[var(--fg-dim)]">{suffix ?? 'no prior period'}</span>
            ) : (
              <span
                className={`inline-flex items-center gap-0.5 font-medium tabular ${
                  positive ? 'text-[var(--success-text)]' :
                  negative ? 'text-[var(--danger-text)]' :
                  'text-[var(--fg-muted)]'
                }`}
              >
                <span aria-hidden>{positive ? '↑' : negative ? '↓' : '→'}</span>
                {Math.abs(delta)}{unit ? 'pp' : '%'}
              </span>
            )}
            {delta != null && <span className="text-[var(--fg-dim)]">vs prior period</span>}
          </div>
        </div>
        {sparkline && sparkline.some((v) => v > 0) && (
          <div className="shrink-0 mt-1">
            <Sparkline values={sparkline} />
          </div>
        )}
      </div>
    </div>
  );
}

import type { LeadStatus } from '@/lib/lead-schema';

/* Status indicators — Linear-style: small dot + text, neutral surface.
   Color encodes meaning, but the chip itself stays calm.            */

const STATUS_STYLES: Record<LeadStatus, { dot: string; label: string }> = {
  'new':         { dot: '#00a86b', label: 'New' },
  'contacted':   { dot: '#2563eb', label: 'Contacted' },
  'scheduled':   { dot: '#7c3aed', label: 'Scheduled' },
  'in-service':  { dot: '#d97706', label: 'In service' },
  'completed':   { dot: '#16a34a', label: 'Completed' },
  'no-show':     { dot: '#dc2626', label: 'No-show' },
  'lost':        { dot: '#71717a', label: 'Lost' },
};

export function StatusPill({ status }: { status: LeadStatus }) {
  const s = STATUS_STYLES[status];
  return (
    <span className="tag">
      <span className="tag-dot" style={{ background: s.dot }} />
      <span className="text-[var(--fg)]">{s.label}</span>
    </span>
  );
}

const RISK_STYLES = {
  green:  { dot: '#16a34a', text: 'Healthy'  },
  yellow: { dot: '#d97706', text: 'Monitor'  },
  orange: { dot: '#ea580c', text: 'Warning'  },
  red:    { dot: '#dc2626', text: 'Critical' },
} as const;

export function RiskPill({ tier }: { tier: 'green' | 'yellow' | 'orange' | 'red' }) {
  const s = RISK_STYLES[tier] ?? RISK_STYLES.green;
  return (
    <span className="tag">
      <span className="tag-dot" style={{ background: s.dot }} />
      <span className="text-[var(--fg)]">{s.text}</span>
    </span>
  );
}

/* Bare dot used inside dense tables when text would be redundant */
export function RiskDot({ tier, title }: { tier: 'green' | 'yellow' | 'orange' | 'red'; title?: string }) {
  const s = RISK_STYLES[tier] ?? RISK_STYLES.green;
  return (
    <span
      className="inline-block w-2 h-2 rounded-full shrink-0"
      style={{ background: s.dot }}
      title={title ?? s.text}
    />
  );
}

export function severityColor(sev: string): string {
  const s = sev.toLowerCase();
  if (s.includes('crit') || s.includes('high')) return '#dc2626';
  if (s.includes('warn') || s.includes('med'))  return '#d97706';
  if (s.includes('mon')  || s.includes('low'))  return '#2563eb';
  return '#059669';
}

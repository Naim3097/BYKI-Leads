// ─── BYKI Leads — TypeScript SDK ──────────────────────────────────
// Drop this single file into the BYKI-V10 mobile app and call
// submitLead() to push a completed diagnostic into the workshop
// dashboard. Zero dependencies.
//
// Compatible with Node 18+, modern browsers, React Native (where
// fetch is available).

export type BranchId =
  | 'shah-alam-jalan-kebun'
  | 'shah-alam-alam-impian'
  | 'johor-bahru-tampoi';

export type RiskTier = 'green' | 'yellow' | 'orange' | 'red';
export type DtcSource = 'stored' | 'pending' | 'permanent';
export type TransmissionType = 'auto' | 'manual' | 'cvt' | 'unknown';
export type TimeSlot = 'morning' | 'afternoon' | 'evening';
export type RoutingMethod = 'manual-pick' | 'nearest-geo';

export interface LeadPayload {
  branchId: BranchId;
  routingMethod: RoutingMethod;
  clientAppVersion?: string;
  customer: {
    uid: string | null;
    email: string | null;
    name: string;
    phone: string;
  };
  vehicle: {
    make: string;
    model: string;
    year: number;
    plate: string | null;
    transmissionType: TransmissionType;
  };
  diagnosis: {
    overallScore: number;
    overallRiskTier: RiskTier;
    systems: Array<{
      name: string;
      score: number;
      riskTier: RiskTier;
      findings: string[];
    }>;
    dtcs: Array<{ code: string; description: string; source: DtcSource }>;
    diagnosticMatches: Array<{
      severity: string;
      description: string;
      recommendation: string;
    }>;
    rawReport: string;
  };
  preferredVisit: {
    date: string | null;     // YYYY-MM-DD
    timeSlot: TimeSlot | null;
    notes: string | null;
  };
  whatsappOpened: boolean;
}

export interface SubmitOptions {
  endpoint: string;          // e.g. https://leads.byki.my/api/leads
  secret: string;            // shared X-BYKI-Submit-Secret
  origin?: string;           // optional Origin header (browser only)
  timeoutMs?: number;        // default 15000
  retries?: number;          // default 3 (only on 429 / 5xx)
}

export type SubmitResult =
  | { ok: true; id: string }
  | { ok: false; status: number; error: string; issues?: unknown };

const DEFAULT_TIMEOUT = 15_000;
const DEFAULT_RETRIES = 3;
const RETRY_BACKOFF_MS = [2_000, 5_000, 15_000];

export async function submitLead(
  payload: LeadPayload,
  opts: SubmitOptions,
): Promise<SubmitResult> {
  const retries = opts.retries ?? DEFAULT_RETRIES;
  let lastErr: SubmitResult | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const result = await postOnce(payload, opts);
      if (result.ok) return result;

      // Retry only on 429 / 5xx
      if (result.status === 429 || result.status >= 500) {
        lastErr = result;
        const delay = RETRY_BACKOFF_MS[Math.min(attempt, RETRY_BACKOFF_MS.length - 1)];
        if (attempt < retries) await sleep(delay);
        continue;
      }
      return result;
    } catch (err) {
      lastErr = {
        ok: false,
        status: 0,
        error: 'network_error',
        issues: String(err),
      };
      if (attempt < retries) await sleep(RETRY_BACKOFF_MS[Math.min(attempt, RETRY_BACKOFF_MS.length - 1)]);
    }
  }
  return lastErr ?? { ok: false, status: 0, error: 'unknown' };
}

async function postOnce(
  payload: LeadPayload,
  opts: SubmitOptions,
): Promise<SubmitResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? DEFAULT_TIMEOUT);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-BYKI-Submit-Secret': opts.secret,
  };
  if (opts.origin) headers['Origin'] = opts.origin;

  try {
    const res = await fetch(opts.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const json = await safeJson(res);
    if (res.ok && json && typeof json.id === 'string') {
      return { ok: true, id: json.id };
    }
    return {
      ok: false,
      status: res.status,
      error: (json && typeof json.error === 'string') ? json.error : 'unknown',
      issues: json && json.issues,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function safeJson(res: Response): Promise<{ id?: string; error?: string; issues?: unknown } | null> {
  try {
    return (await res.json()) as { id?: string; error?: string; issues?: unknown };
  } catch {
    return null;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

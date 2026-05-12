// ─── CORS helper for the /api/leads ingest route ─────────────────
// Only origins listed in LEADS_ALLOWED_ORIGINS may submit leads.

export function allowedOrigins(): string[] {
  return (process.env.LEADS_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function corsHeadersFor(origin: string | null): HeadersInit {
  const allowed = allowedOrigins();
  const ok = origin && allowed.includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin! : 'null',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-BYKI-Submit-Secret',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };
}

export function isOriginAllowed(origin: string | null): boolean {
  if (!origin) return false;
  return allowedOrigins().includes(origin);
}

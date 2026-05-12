// ─── Simple in-memory rate limiter ───────────────────────────────
// Keyed by arbitrary string (IP, phone, etc). Resets every windowMs.
// Suitable for a single-process deploy (Vercel serverless: best-effort,
// not a hard guarantee — fine for spam mitigation on top of the shared
// secret + CORS check). Swap to Upstash Redis later by re-implementing
// `rateLimitOk` with the same signature.

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export interface RateLimitOptions {
  windowMs?: number;
  max?: number;
}

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  limit: number;
  resetAt: number;
  retryAfterSec?: number;
}

export function rateLimitOk(key: string, opts: RateLimitOptions = {}): RateLimitResult {
  const windowMs = opts.windowMs ?? 60_000;
  const max = opts.max ?? 10;
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    const resetAt = now + windowMs;
    buckets.set(key, { count: 1, resetAt });
    return { ok: true, remaining: max - 1, limit: max, resetAt };
  }
  if (bucket.count >= max) {
    return {
      ok: false,
      remaining: 0,
      limit: max,
      resetAt: bucket.resetAt,
      retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000),
    };
  }
  bucket.count += 1;
  return { ok: true, remaining: max - bucket.count, limit: max, resetAt: bucket.resetAt };
}

export function getClientIp(headers: Headers): string {
  return (
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    headers.get('x-real-ip') ??
    'unknown'
  );
}

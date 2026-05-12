// ─── POST /api/leads — receive a lead from BYKI ──────────────────
// Validates → rate-limits → checks shared secret → writes to Firestore.

import { NextRequest, NextResponse } from 'next/server';
import { getAdmin } from '@/lib/firebase-admin';
import { getBranch } from '@/lib/branches';
import { leadSubmissionSchema } from '@/lib/lead-schema';
import { corsHeadersFor, isOriginAllowed } from '@/lib/cors';
import { rateLimitOk, getClientIp } from '@/lib/rate-limit';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: corsHeadersFor(req.headers.get('origin')) });
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin');
  const cors = corsHeadersFor(origin);

  // 1. CORS gate (origin must be allow-listed)
  if (!isOriginAllowed(origin)) {
    return NextResponse.json({ error: 'origin_not_allowed' }, { status: 403, headers: cors });
  }

  // 2. Shared secret — REQUIRED in production, optional in dev.
  const requiredSecret = process.env.LEADS_SUBMIT_SECRET;
  if (process.env.NODE_ENV === 'production' && (!requiredSecret || requiredSecret.length < 16)) {
    console.error('[leads:POST] LEADS_SUBMIT_SECRET missing or too short in production — refusing all submissions');
    return NextResponse.json({ error: 'server_misconfigured' }, { status: 503, headers: cors });
  }
  if (requiredSecret && requiredSecret.length > 0) {
    const provided = req.headers.get('x-byki-submit-secret');
    if (provided !== requiredSecret) {
      return NextResponse.json({ error: 'invalid_secret' }, { status: 401, headers: cors });
    }
  }

  // 3. Rate limit per IP (10/min) — coarse first-line throttle.
  const ip = getClientIp(req.headers);
  const rlIp = rateLimitOk(`leads:ip:${ip}`, { windowMs: 60_000, max: 10 });
  if (!rlIp.ok) {
    return NextResponse.json(
      { error: 'rate_limited', scope: 'ip', retryAfterSec: rlIp.retryAfterSec },
      {
        status: 429,
        headers: {
          ...cors,
          'Retry-After': String(rlIp.retryAfterSec ?? 60),
          'X-RateLimit-Limit': String(rlIp.limit),
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Reset': String(Math.ceil(rlIp.resetAt / 1000)),
        },
      },
    );
  }

  // 4. Parse + validate
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400, headers: cors });
  }

  const parsed = leadSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_payload', issues: parsed.error.issues },
      { status: 422, headers: cors },
    );
  }

  const lead = parsed.data;
  const branch = getBranch(lead.branchId);
  if (!branch) {
    return NextResponse.json({ error: 'unknown_branch' }, { status: 422, headers: cors });
  }

  // 4b. Per-phone throttle (3/hour) — stops accidental retry storms and
  // de-dupes a customer being submitted by the BYKI app dozens of times.
  // Run after schema validation so we know `customer.phone` is present.
  const phoneKey = lead.customer.phone.replace(/[^0-9]/g, '');
  if (phoneKey.length >= 7) {
    const rlPhone = rateLimitOk(`leads:phone:${phoneKey}`, { windowMs: 60 * 60_000, max: 3 });
    if (!rlPhone.ok) {
      return NextResponse.json(
        { error: 'rate_limited', scope: 'phone', retryAfterSec: rlPhone.retryAfterSec },
        {
          status: 429,
          headers: {
            ...cors,
            'Retry-After': String(rlPhone.retryAfterSec ?? 3600),
            'X-RateLimit-Limit': String(rlPhone.limit),
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': String(Math.ceil(rlPhone.resetAt / 1000)),
          },
        },
      );
    }
  }

  // 5. Persist
  try {
    const { db } = getAdmin();
    const docRef = await db.collection('leads').add({
      ...lead,
      branchName: branch.name,
      status: 'new',
      assignedTo: null,
      source: 'byki-app',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return NextResponse.json(
      { ok: true, id: docRef.id },
      {
        status: 201,
        headers: {
          ...cors,
          'X-RateLimit-Limit': String(rlIp.limit),
          'X-RateLimit-Remaining': String(rlIp.remaining),
          'X-RateLimit-Reset': String(Math.ceil(rlIp.resetAt / 1000)),
        },
      },
    );
  } catch (err) {
    console.error('[leads:POST] write failed', err);
    return NextResponse.json({ error: 'write_failed' }, { status: 500, headers: cors });
  }
}

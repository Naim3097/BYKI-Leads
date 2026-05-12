// ─── Edge middleware ─────────────────────────────────────────────
// Currently used only to gate the *staging* deployment behind HTTP
// basic auth so leads from QA testing don't pollute production data
// and the staging URL stays unindexed.
//
// Activation: set `STAGING_BASIC_AUTH=user:pass` on the staging
// Vercel project. Leave it unset on production — middleware becomes
// a no-op.

import { NextRequest, NextResponse } from 'next/server';

export const config = {
  // Skip static assets, API routes (they have their own auth), and the
  // public lead-form path so BYKI-V10 → /api/leads stays open.
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|api/leads|robots.txt|sitemap.xml).*)',
  ],
};

export function middleware(req: NextRequest) {
  const gate = process.env.STAGING_BASIC_AUTH;
  if (!gate) return NextResponse.next();

  const [expectedUser, expectedPass] = gate.split(':');
  if (!expectedUser || !expectedPass) return NextResponse.next();

  const auth = req.headers.get('authorization');
  if (auth?.startsWith('Basic ')) {
    try {
      const decoded = atob(auth.slice(6));
      const [user, pass] = decoded.split(':');
      if (user === expectedUser && pass === expectedPass) {
        return NextResponse.next();
      }
    } catch {
      // fall through to 401
    }
  }

  return new NextResponse('Authentication required', {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Basic realm="byki-leads staging"',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

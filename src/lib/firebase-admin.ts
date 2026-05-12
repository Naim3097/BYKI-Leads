// ─── Firebase Admin SDK (server only) ────────────────────────────
// Used by API routes & seed scripts. Initialised lazily so missing
// credentials don't crash next build at module-load time.

import {
  initializeApp,
  cert,
  getApps,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

let cached: { app: App; db: Firestore; auth: Auth } | null = null;

function loadServiceAccount(): ServiceAccount | null {
  // Preferred: full JSON in one env var (raw or base64).
  const json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (json && json.trim().length > 0) {
    try {
      const decoded = json.trim().startsWith('{')
        ? json
        : Buffer.from(json, 'base64').toString('utf8');
      const parsed = JSON.parse(decoded);
      return {
        projectId: parsed.project_id,
        clientEmail: parsed.client_email,
        privateKey: parsed.private_key,
      };
    } catch (err) {
      console.error('[byki-leads] Failed to parse FIREBASE_SERVICE_ACCOUNT_JSON:', err);
    }
  }
  // Fallback: 3 separate vars
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey };
  }
  return null;
}

export function getAdmin(): { app: App; db: Firestore; auth: Auth } {
  if (cached) return cached;

  const sa = loadServiceAccount();
  if (!sa) {
    throw new Error(
      '[byki-leads] Firebase Admin credentials missing. Set FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_PROJECT_ID/CLIENT_EMAIL/PRIVATE_KEY.',
    );
  }

  const app = getApps().length ? getApps()[0]! : initializeApp({ credential: cert(sa) });
  cached = { app, db: getFirestore(app), auth: getAuth(app) };
  return cached;
}

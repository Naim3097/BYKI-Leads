// ─── Seed owner staff docs ───────────────────────────────────────
// Usage:
//   1. Set env (see .env.example) — needs FIREBASE_SERVICE_ACCOUNT_JSON
//      and SEED_OWNER_EMAILS=onextransmission@gmail.com,sales@nexovadigital.com
//   2. Each owner must already have a Firebase Auth account in this project
//      (sign up via /login once with Google or email/password — they'll be
//      rejected because no staff doc yet, that's fine).
//   3. Run:  npm run seed:owners
//
// The script looks up the Auth user by email and creates /staff/{uid}
// with role='owner'. Idempotent — safe to run multiple times.

import { config } from 'dotenv';
config({ path: '.env.local' });
config({ path: '.env' });

import { getAdmin } from '../src/lib/firebase-admin';

async function main() {
  const emails = (process.env.SEED_OWNER_EMAILS ?? '')
    .split(',').map((s) => s.trim()).filter(Boolean);

  if (emails.length === 0) {
    console.error('No SEED_OWNER_EMAILS set.');
    process.exit(1);
  }

  const { auth, db } = getAdmin();
  console.log(`Seeding ${emails.length} owner(s)…`);

  for (const email of emails) {
    try {
      const user = await auth.getUserByEmail(email);
      await db.collection('staff').doc(user.uid).set({
        role: 'owner',
        branchId: null,
        email: user.email,
        name: user.displayName ?? null,
        createdAt: new Date(),
      }, { merge: true });
      console.log(`  ✓ ${email}  (uid: ${user.uid})`);
    } catch (err) {
      const code = (err as { code?: string }).code ?? '';
      if (code === 'auth/user-not-found') {
        console.warn(`  ✗ ${email}  — no Firebase Auth user. Sign up first at /login.`);
      } else {
        console.error(`  ✗ ${email}  —`, err);
      }
    }
  }

  console.log('Done.');
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });

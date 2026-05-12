# BYKI Leads

Workshop lead-management dashboard for the **BYKI** vehicle-diagnostics web app.

When a customer finishes a scan in BYKI and clicks the WhatsApp CTA, we now
**also** persist the lead to Firestore so the workshop has a permanent record
and a workflow tool — the WhatsApp deep link still opens as before, so the
customer experience is unchanged.

```
[BYKI app]  ──POST /api/leads──►  [byki-leads]  ──►  [Firestore]
     │                                                   ▲
     └──also opens wa.me  (parallel, unchanged UX)       │
                                                         │
[Workshop staff] ──login──►  [Dashboard]  ◄──────────────┘
```

## Branches handled

| Branch | Region | Phone |
|---|---|---|
| One X Transmission | Shah Alam — Jalan Kebun | +60 10-202 0723 |
| MNA Dynamic Torque | Shah Alam — Alam Impian | +60 11-1174 1442 |
| Dseventeen Work Motor | Johor Bahru — Tampoi | +60 11-3046 3476 |

## Tech stack

- **Next.js 15** (App Router, Turbopack, API routes)
- **Firebase Auth** (Google + email/password) — same project as BYKI
- **Firestore** (leads + staff collections, rules-protected)
- **Tailwind v4**
- **Zod** for schema validation
- **Zustand** for client state

## Setup

### 1. Install

```powershell
cd C:\Users\danis\byki-leads
npm install
```

### 2. Configure environment

Copy `.env.example` to `.env.local` and fill in:

- **Web SDK** (6 `NEXT_PUBLIC_FIREBASE_*` keys) — from Firebase Console →
  Project Settings → Your apps → Web app. **Use the same Firebase project as BYKI.**
- **Admin SDK** — Firebase Console → Project Settings → Service accounts →
  *Generate new private key*. Save the JSON file somewhere safe (do NOT commit),
  then either paste its raw JSON into `FIREBASE_SERVICE_ACCOUNT_JSON` or
  base64-encode it.
- **`LEADS_ALLOWED_ORIGINS`** — the BYKI origins that may POST to `/api/leads`
  (comma-separated). Dev: `http://localhost:3000`. Prod: `https://byki.your-domain`.
- **`LEADS_SUBMIT_SECRET`** — generate with `openssl rand -hex 32`. BYKI must
  send this in the `X-BYKI-Submit-Secret` header.

### 3. Deploy Firestore rules + indexes

```powershell
# one-time, if Firebase CLI not installed:
npm i -g firebase-tools
firebase login
firebase use <your-project-id>

# then:
firebase deploy --only firestore:rules,firestore:indexes
```

### 4. Seed the owner accounts

Both owner emails must first **sign up at `/login`** (Google or email/password).
They'll be rejected ("not authorised") — that's expected, we just need their
Firebase Auth UID to exist.

Then:

```powershell
npm run seed:owners
```

This creates `/staff/{uid}` docs with `role: 'owner'` for both addresses
listed in `SEED_OWNER_EMAILS`. Now they can sign in and see the dashboard.

### 5. Run

```powershell
# byki-leads runs on port 3001 so it doesn't collide with BYKI on 3000
npm run dev -- -p 3001
```

- Dashboard: http://localhost:3001/dashboard
- Health: http://localhost:3001/api/health

## Adding branch staff

After owners are seeded, sign in as an owner and go to **Dashboard → Staff**.
1. Have the staff member sign up at `/login` first (rejected on first try).
2. From the Firebase Console, copy their UID.
3. Manually create `/staff/{uid}` doc with `{ role: 'branch-admin' | 'branch-staff', branchId: 'shah-alam-jalan-kebun' }`.

(A self-service "approve pending sign-ups" UI is a planned enhancement.)

## API

### `POST /api/leads`
Public ingest from the BYKI app. Requires:
- `Origin` header in `LEADS_ALLOWED_ORIGINS`
- `X-BYKI-Submit-Secret` header matching `LEADS_SUBMIT_SECRET` (if set)
- JSON body matching `leadSubmissionSchema` (see [src/lib/lead-schema.ts](src/lib/lead-schema.ts))

Returns `201 { ok: true, id }` on success.

Rate-limited to 10/min/IP.

### `GET /api/leads/[id]` · `PATCH /api/leads/[id]`
Staff-only. Requires `Authorization: Bearer <Firebase ID token>`. PATCH accepts
`{ status?, assignedTo? }`.

### `POST /api/leads/[id]/notes`
Staff-only. Adds an internal note.

### `GET /api/health`
Liveness probe.

## Security

- **CORS allow-list** + **shared-secret header** for `/api/leads` (defence in depth).
- **Rate limit** (10/min/IP) — best-effort, in-memory.
- **Firestore rules** enforce branch scoping server-side; the client cannot
  query leads outside its branch even with a tampered request.
- **No client writes to `/leads`** — all creates go through the Admin-SDK route
  so the schema is always validated.
- **Service-account JSON** never leaves the server (`firebase-admin.ts` is
  Node-only; never imported from a client component).

## Deploying

This app is server-rendered (uses API routes + Admin SDK), so it cannot be
exported to a static host. Recommended target: **Vercel**.

- Add all env vars from `.env.example` to Vercel project settings.
- For `FIREBASE_SERVICE_ACCOUNT_JSON`, paste the raw JSON or base64-encode it.
- Update `LEADS_ALLOWED_ORIGINS` to your production BYKI URL.

## BYKI side wiring

The BYKI app needs:
1. A pre-CTA modal collecting name, phone, vehicle, preferred visit.
2. A `fetch('https://leads.your-domain/api/leads', { … })` call with the
   submit secret header, fired in parallel with the existing `wa.me` open.
3. A user profile page to edit cached customer/vehicle info.

See `docs/byki-integration.md` (planned).

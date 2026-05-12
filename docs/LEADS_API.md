# BYKI Leads — Ingest API Contract

> **For:** BYKI-V10 mobile app team
> **Endpoint owner:** BYKI Leads dashboard (`byki-leads`)
> **Status:** v1 — production-ready
> **Last updated:** 2026-05-12

The BYKI-V10 app calls this endpoint to push a completed diagnostic
session into the workshop dashboard as a new lead. Every successful
POST creates one document under Firestore `leads/{autoId}` and makes
it visible in the workshop's inbox in real time.

---

## 1. Endpoint

| | |
|---|---|
| **URL (prod)** | `https://leads.byki.my/api/leads` *(replace with the deployed Vercel URL)* |
| **URL (dev)** | `http://localhost:3001/api/leads` |
| **Method** | `POST` |
| **Content-Type** | `application/json` |
| **Encoding** | UTF-8 |

## 2. Headers

| Header | Required | Value | Notes |
|---|---|---|---|
| `Content-Type` | yes | `application/json` | |
| `X-BYKI-Submit-Secret` | yes (prod) | The shared secret given to your team | Treat as a password. Store in your secret manager, never in source. Contact Danis for the value. |
| `Origin` | yes (browser) | One of the allow-listed origins | Native app calls (no `Origin` header) bypass CORS but still need the secret. |

**Important:** The dashboard **fails closed** in production — if the
secret env var isn't set on the server it returns `503` and refuses
all submissions. There is no anonymous mode in production.

## 3. Request body

Full JSON shape. All fields are required unless marked optional.

```jsonc
{
  "branchId": "shah-alam-jalan-kebun",          // see §6 for the list
  "routingMethod": "manual-pick",                // "manual-pick" | "nearest-geo"
  "clientAppVersion": "10.4.2",                  // optional; helps debug schema drift

  "customer": {
    "uid": "firebase-auth-uid-or-null",          // null if guest
    "email": "ahmad@example.com",                // or null
    "name": "Ahmad Faizal",                      // 1–120 chars
    "phone": "60123456789"                       // E.164 digits, 7–20 chars
  },

  "vehicle": {
    "make": "Toyota",                            // 1–40 chars
    "model": "Vellfire",                         // 1–60 chars
    "year": 2019,                                // 1980 .. currentYear+1
    "plate": "WXY 1234",                         // or null
    "transmissionType": "cvt"                    // "auto" | "manual" | "cvt" | "unknown"
  },

  "diagnosis": {
    "overallScore": 42,                          // 0..100
    "overallRiskTier": "red",                    // "green" | "yellow" | "orange" | "red"
    "systems": [                                 // 0..30 entries
      {
        "name": "Transmission",                  // ≤ 80 chars
        "score": 28,                             // 0..100
        "riskTier": "red",
        "findings": [                            // 0..20 entries, each ≤ 300 chars
          "Slipping under load between gears 3-4"
        ]
      }
    ],
    "dtcs": [                                    // 0..50 entries
      {
        "code": "P0741",                         // 2..10 chars
        "description": "Torque Converter Clutch Circuit Performance",
        "source": "stored"                       // "stored" | "pending" | "permanent"
      }
    ],
    "diagnosticMatches": [                       // 0..50 entries
      {
        "severity": "critical",                  // free string ≤ 40 chars
        "description": "Transmission slip + DTC P0741",
        "recommendation": "Inspect torque converter; perform stall test"
      }
    ],
    "rawReport": "(optional ≤ 8000 chars text dump from the BYKI scan)"
  },

  "preferredVisit": {
    "date": "2026-05-15",                        // YYYY-MM-DD or null
    "timeSlot": "morning",                       // "morning"|"afternoon"|"evening" or null
    "notes": "Customer prefers Saturday"         // ≤ 500 chars or null
  },

  "whatsappOpened": true                          // did the user open WhatsApp from the app?
}
```

### Field rules at a glance

- All strings are length-bounded — see schema in [`src/lib/lead-schema.ts`](../src/lib/lead-schema.ts) for exact limits.
- Arrays are bounded too (e.g. `systems` ≤ 30, `dtcs` ≤ 50). Beyond that the request is rejected with `422`.
- The server overrides `status`, `assignedTo`, `createdAt`, `updatedAt`, `branchName`, and `source`. You don't send those.

## 4. Responses

| Status | When | Body |
|---|---|---|
| `201 Created` | Lead persisted | `{ "ok": true, "id": "abc123XYZ" }` — the Firestore doc id |
| `400 Bad Request` | Body wasn't valid JSON | `{ "error": "invalid_json" }` |
| `401 Unauthorized` | Wrong / missing `X-BYKI-Submit-Secret` | `{ "error": "invalid_secret" }` |
| `403 Forbidden` | `Origin` not allow-listed (browser only) | `{ "error": "origin_not_allowed" }` |
| `422 Unprocessable Entity` | Schema validation failed | `{ "error": "invalid_payload", "issues": [...] }` (Zod issue list) |
| `422 Unprocessable Entity` | Unknown `branchId` | `{ "error": "unknown_branch" }` |
| `429 Too Many Requests` | Per-IP rate limit hit | `{ "error": "rate_limited", "retryAfterSec": 60 }` + `Retry-After` header |
| `503 Service Unavailable` | Server is missing required secret in prod (misconfiguration on our side) | `{ "error": "server_misconfigured" }` |
| `500 Internal Server Error` | Firestore write failed | `{ "error": "write_failed" }` |

### Retry policy

- `429` and `5xx` → safe to retry with exponential backoff (e.g. 2s, 5s, 15s, 60s — give up after 5 attempts).
- `4xx` other than `429` → **do not retry**, fix the payload.
- Use idempotency on your side: if the user taps "Submit" twice, dedupe locally so you don't create two leads.

## 5. Rate limit

| Window | Max | Scope |
|---|---|---|
| 60 seconds | 30 requests | per source IP |

Far above any legitimate user submission rate. Burst above this gets `429`.

## 6. Branch IDs

Mirror of `src/lib/branches.ts`. Update both files together.

| `branchId` | Workshop | City | Phone |
|---|---|---|---|
| `shah-alam-jalan-kebun` | One X Transmission | Shah Alam | +60 10-202 0723 |
| `shah-alam-alam-impian` | MNA Dynamic Torque | Shah Alam | +60 11-1174 1442 |
| `johor-bahru-tampoi` | Dseventeen Work Motor | Johor Bahru | +60 11-3046 3476 |

## 7. Quick test (curl)

```bash
curl -X POST http://localhost:3001/api/leads \
  -H "Content-Type: application/json" \
  -H "X-BYKI-Submit-Secret: $LEADS_SUBMIT_SECRET" \
  -H "Origin: http://localhost:3000" \
  -d @sample-lead.json
```

Or use the bundled smoke-test script:

```bash
npm run test:ingest          # uses .env.local
```

## 8. TypeScript SDK

If your app is TypeScript, drop in [`docs/byki-leads-sdk.ts`](./byki-leads-sdk.ts):

```ts
import { submitLead, type LeadPayload } from './byki-leads-sdk';

const result = await submitLead(payload, {
  endpoint: process.env.BYKI_LEADS_ENDPOINT!,
  secret:   process.env.BYKI_LEADS_SECRET!,
});
if (!result.ok) {
  // result.error is one of the codes in §4
}
```

## 9. Changelog

| Version | Date | Change |
|---|---|---|
| v1 | 2026-05-12 | Initial release |

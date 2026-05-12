# BYKI Leads — Production Readiness Checklist

> Status snapshot: **MVP feature-complete on Firestore + Firebase Auth, demo data only.**
> Goal: take this from demo to safe-to-onboard-real-workshops.
> Owner: Danis · Last updated: 2026-05-12

Legend: 🔴 blocker · 🟠 core gap · 🟡 operational · 🟢 hygiene · 📦 nice-to-have

---

## 🔴 Blockers (do before any real customer touches it)

| # | Item | Notes |
|---|---|---|
| 1 | **Deploy Firestore security rules** | `firestore.rules` already written. Needs `firebase deploy --only firestore:rules`. Currently any signed-in user can read/write any branch. |
| 2 | **Deploy Firestore composite indexes** | `firestore.indexes.json` exists. Branch-user filtered queries throw without it. `firebase deploy --only firestore:indexes`. |
| 3 | **Lock down `/api/*` routes** | Verify every route validates Firebase ID token + role server-side, not client trust. |
| 4 | **Env secrets audit** | `FIREBASE_SERVICE_ACCOUNT_JSON` must live in Vercel env vars only. Rotate demo key before launch. |
| 5 | **Disable demo seed in prod** | `scripts/seed-demo.ts` dev-only; demo accounts removed from prod Firebase project. |

## 🟠 Core product gaps (the actual loop)

| # | Item | Notes |
|---|---|---|
| 6 | **BYKI-V10 → POST `/api/leads`** | Without this no real leads ever arrive. Define payload schema, add API key header, document for BYKI app team. |
| 7 | **Lead assignment** | `assignedTo: staffId` field + UI to assign/reassign. Without owners, leads orphan. |
| 8 | **Status-change audit log** | `leads/{id}/events` subcollection. Required for disputes / SLA. |
| 9 | **Notifications** | Email (Resend) or in-app toast on new lead. Otherwise leads sit unseen. |

## 🟡 Operational essentials

| # | Item | Notes |
|---|---|---|
| 10 | Pagination / virtualization on inbox | Currently loads every lead. Breaks at ~500. |
| 11 | Server-side search | Current search filters loaded array only. |
| 12 | SLA aging flag | Visual flag when a lead sits in NEW > X hours. |
| 13 | Bulk actions | Multi-select → status / assign / export. |
| 14 | CSV / Excel export | Owners ask for this in week one. |
| 15 | Soft delete + restore | Instead of hard delete. |
| 16 | Rate limit `/api/leads` POST | Public endpoint = abuse target. Use Upstash or Vercel KV. |

## 🟢 Production hygiene

| # | Item | Notes |
|---|---|---|
| 17 | Sentry on client + API routes | Error monitoring. |
| 18 | PostHog | Funnel: lead created → contacted → completed. |
| 19 | Daily Firestore backup to GCS | Schedule export. |
| 20 | CI on every PR | `tsc --noEmit`, `eslint`, `next build`. |
| 21 | Custom domain + SSL on Vercel | Env split staging/prod. |
| 22 | Privacy + Terms + PDPA consent | Malaysia requirement on public lead-capture form. |
| 23 | Brand polish | Favicon, OG image, page titles. |
| 24 | Mobile QA at 360px | Staff use phones in workshop. |

## 📦 High-leverage extras

- PWA (pin to home screen for branch-user)
- Dark mode (tokens already in `globals.css`)
- Webhook out on status change → lets BYKI-V10 sync back
- Twilio / WhatsApp Cloud API for tap-to-message customer

---

## Execution order

1. **#1 + #2** — deploy rules + indexes (closes the security hole + unblocks branch-user queries)
2. **#3 + #4** — API auth audit + secrets rotation
3. **#6** — BYKI-V10 ingest integration (the actual product)
4. **#7 + #8** — assignment + audit log (minimum to run a real team)
5. **#9 + #12** — notifications + SLA aging
6. **#10 + #11 + #14** — pagination + search + export (scale + ops requests)
7. **#17–#21** — observability + CI + custom domain
8. Remaining 🟡 / 🟢 / 📦 as time permits

---

## Progress log

- [x] 1. Firestore security rules deployed (2026-05-12)
- [x] 2. Firestore composite indexes deployed (2026-05-12)
- [x] 3. API routes auth-audited (2026-05-12)
  - All mutating routes verify Firebase ID token + staff role server-side
  - `/api/leads` POST now fails-closed in production if `LEADS_SUBMIT_SECRET` is missing/short
  - Audit doc: see this file's commit history
- [ ] 4. Service-account key rotated, env audit clean
- [x] 5. Demo data path disabled in prod (2026-05-12 — `scripts/seed-demo.ts` refuses to run against `byki-v10-prod` unless `FORCE_SEED_PROD=1`)
- [x] 6. BYKI-V10 ingest live (2026-05-12 — contract published at `docs/LEADS_API.md`, SDK at `docs/byki-leads-sdk.ts`, smoke test `npm run test:ingest`)
- [x] 7. Assignment field + UI (2026-05-12 — `assignedTo` patched via `/api/leads/[id]`, dropdown on lead detail filters owner + same-branch staff)
- [x] 8. Audit log (2026-05-12 — `leads/{id}/events` subcollection auto-written on any status/assignedTo change, rendered in Activity rail with human-readable diffs)
- [x] 9a. In-app new-lead toast on inbox (2026-05-12 — onSnapshot diff vs first-load baseline, toast + `document.title` flash when tab is hidden, click navigates to lead)
- [ ] 9b. Email/Resend notifications (deferred until Resend integration)
- [x] 12. SLA aging dot on inbox (2026-05-12 — amber after 2h NEW, red after 6h NEW, only on status==='new')
- [x] 10. Pagination on inbox (2026-05-13 — 100/page, "Load more" up to 1000, resets on filter change)
- [x] 11. Server-side search (2026-05-13 — phone-like queries (≥7 digits) trigger debounced Firestore `customer.phone == ?` query scoped to branch, merged with loaded page; non-phone queries fall back to client filter)
- [x] 14. CSV export (2026-05-13 — exports current filtered view, RFC-4180 escaping, filename `byki-leads-YYYY-MM-DD.csv`)
- [x] 16. Rate limit `/api/leads` POST (2026-05-13 — two-tier in-memory token bucket: 10/min/IP + 3/hour/phone, returns 429 + `Retry-After` + `X-RateLimit-*` headers, swap-to-Upstash is one-file change in `src/lib/rate-limit.ts`)
- [x] 20. CI on every PR (2026-05-13 — `.github/workflows/ci.yml` runs lint + typecheck + build on push/PR to `main` and `staging`; ESLint 9 flat config at `eslint.config.mjs`; `npm run typecheck` script added)
- [x] 21. Custom domain + SSL on Vercel — *infra prepared* (2026-05-13 — `vercel.json` with sin1 region + security headers, `src/middleware.ts` basic-auth gate for staging, `src/app/robots.ts` blocks crawlers off-prod, full runbook at `docs/DEPLOYMENT.md`. Actual Vercel project creation + custom domain pending user execution.)
- [ ] 13. Bulk actions
- [ ] 15. Soft delete + restore
- [ ] 17. Sentry (needs Sentry account)
- [ ] 18. PostHog (needs PostHog account)
- [ ] 19. Daily Firestore backup
- [ ] 22. PDPA consent + Privacy/Terms
- [ ] 23. Brand polish (favicon, OG)
- [ ] 24. Mobile QA at 360px

# Deployment & Environments

How byki-leads ships from a local machine to a real customer-facing URL.

---

## TL;DR

| Env | Branch | URL (target) | Firebase project | Basic auth | Robots |
|---|---|---|---|---|---|
| **dev** | (local) | `http://localhost:3001` | `byki-v10-database` | off | n/a |
| **staging** | `staging` | `byki-leads-staging.vercel.app` | `byki-v10-database` *(shared for now)* | **on** | `disallow: /` |
| **production** | `main` | `leads.byki.app` *(target)* | `byki-v10-prod` *(when provisioned)* | off | partial |

Staging and production are **separate Vercel projects** pointing at the same GitHub repo, each filtered to one branch. This is the cleanest split — no conditional config, no env-var gymnastics, you can blow staging away without touching prod.

---

## One-time setup

### 1. Initialise git + push to GitHub

```pwsh
cd C:\Users\danis\byki-leads
git init
git add -A
git commit -m "chore: initial commit"
gh repo create byki-leads --private --source=. --remote=origin --push
git checkout -b staging
git push -u origin staging
git checkout main
```

> If you don't have `gh` CLI, create the repo manually on github.com and `git remote add origin <url>` instead.

### 2. Create Vercel projects

Repeat for **production** (`main` branch) and **staging** (`staging` branch):

1. https://vercel.com/new → import `byki-leads`
2. **Project name**: `byki-leads` (prod) / `byki-leads-staging` (staging)
3. **Production Branch**: `main` for prod, `staging` for staging
4. **Framework**: Next.js (autodetected)
5. **Region**: Singapore (`sin1`) — closest to KL/JB
6. **Environment Variables** — paste from `.env.local`:

   | Key | Value | Notes |
   |---|---|---|
   | `NEXT_PUBLIC_FIREBASE_API_KEY` | … | from Firebase console |
   | `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | … | |
   | `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | `byki-v10-database` | swap to `byki-v10-prod` later |
   | `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | … | |
   | `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | … | |
   | `NEXT_PUBLIC_FIREBASE_APP_ID` | … | |
   | `FIREBASE_SERVICE_ACCOUNT_JSON` | base64 service-account JSON | **Sensitive** |
   | `LEADS_SUBMIT_SECRET` | 64-char hex | **must match BYKI-V10** |
   | `LEADS_ALLOWED_ORIGINS` | `https://app.byki.com` (prod) / `https://staging.byki.com,http://localhost:3000` (staging) | |
   | `STAGING_BASIC_AUTH` | `staff:somepassword` | **staging only** — leave UNSET in prod |

7. Deploy. First build will take ~2 min.

### 3. Wire production branch protection

GitHub → Settings → Branches → Add rule:

- Branch name pattern: `main`
- Require pull request before merging
- Require status checks to pass: `verify` (the CI job)
- Do not allow bypassing

This ensures every merge to `main` (= every prod deploy) has been linted/typechecked/built green.

---

## Day-to-day flow

```
local feature work
  └─> push to feature branch
      └─> open PR into `staging`
          ├─ CI runs (lint + typecheck + build)
          └─ merge → auto-deploys to byki-leads-staging.vercel.app
              └─ smoke test there
                  └─ open PR from `staging` into `main`
                      └─ merge → auto-deploys to production
```

Hotfix path: PR straight into `main`, then back-merge `main → staging` so they don't drift.

---

## Staging-specific behaviour

These are wired in code, no manual toggling per env:

- **`src/middleware.ts`** — if `STAGING_BASIC_AUTH=user:pass` is set, every page request requires HTTP basic auth. `/api/leads` is exempted so the BYKI app can still POST. Unset the env var in production.
- **`src/app/robots.ts`** — emits `disallow: /` for everything except `VERCEL_ENV=production`. So previews + staging are uncrawlable by default.
- **`vercel.json`** — adds `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy` headers globally. `/api/*` also gets `X-Robots-Tag: noindex`.

---

## When you provision a separate prod Firebase project

Currently staging + prod share `byki-v10-database`. To split:

1. Create `byki-v10-prod` in Firebase console, asia-southeast1.
2. `firebase use --add` → alias `prod` → `byki-v10-prod`.
3. Deploy rules + indexes there: `firebase deploy --only firestore --project prod`.
4. Run `npm run seed:owners -- --project=byki-v10-prod` (once) to seed staff.
5. In the **production** Vercel project, swap `NEXT_PUBLIC_FIREBASE_*` and `FIREBASE_SERVICE_ACCOUNT_JSON` to the new project's values.
6. Redeploy.
7. The seed-demo guard (`SEED_PROD_PROJECT_IDS=byki-v10-prod`) already prevents accidental demo seeds against prod.

---

## Rotating the shared submit secret

When you suspect compromise, or quarterly:

1. Generate new value: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
2. Update **both** Vercel projects' `LEADS_SUBMIT_SECRET`.
3. Update BYKI-V10's `NEXT_PUBLIC_LEADS_SUBMIT_SECRET` and redeploy.
4. There is a 1–2 min window where in-flight BYKI-V10 sessions still use the old secret. They'll get 401 and the SDK retries via the offline queue, so no data is lost.

---

## Smoke checks after every deploy

Open the deployed URL and confirm:

- [ ] `/login` renders, magic-link sends
- [ ] `/dashboard` shows expected leads for the test user's branch
- [ ] `/api/health` returns 200
- [ ] `curl -i https://<url>/api/leads -H 'origin: https://wrong.com'` → 403
- [ ] CSV export downloads
- [ ] (staging only) basic-auth prompt appears before any page renders

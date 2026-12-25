# Runbook — deploy once, then run it

One file for production: first-deploy checklist, every deploy after, recurring
jobs, limits, and incidents. Historical long-forms live in git history.

## First deploy (one time, ~30 min of clicking)

1. **Neon** (neon.tech, GitHub login) → project `needit`, Singapore region.
   Note host / db / user / password. Free tier = 0.5 GB.
2. **Render** (render.com, GitHub login) → New → Blueprint → this repo.
   Set the env vars below, deploy, then hit `/api/health/` for
   `{"status":"ok"}`.
3. **Remove `ADMIN_EMAIL` / `ADMIN_PASSWORD`** from Render after the superuser
   is confirmed at `/admin/`.
4. The GitHub `production` environment already exists and only accepts
   protected branches. Store `RENDER_DEPLOY_HOOK_URL` there from Render
   service → Settings → Deploy Hook. No required reviewer is configured for
   the environment. The manual workflow checks both CI jobs for the exact
   commit before it deploys. See `deployment-lifecycle.md`.
5. **Cloudflare Pages** project `need-it` is already connected to
   `SKParthiv/need-it` with root `web`, build `npm run build`, and output
   `dist`. Its Pages URL is `https://need-it.pages.dev`. Production deploys
   and previews are disabled, and no deployment has run yet. After the PR is
   merged, set the two `VITE_*` variables below, allow this Pages origin in
   Render `CORS_ALLOWED_ORIGINS` and Google Authorized JavaScript origins,
   then enable production deployments from `main` in Pages settings.
6. **Google Cloud** → OAuth consent screen (External, publish it) → Web client
   ID approved for SASTRA Workspace with JavaScript origins: Pages URL and
   `http://localhost:3000`. Use the same client ID in Render
   (`GOOGLE_CLIENT_ID`) and Pages (`VITE_GOOGLE_CLIENT_ID`). Keep
   `COLLEGE_EMAIL_DOMAINS=sastra.ac.in`; the API rejects missing or mismatched
   hosted-domain claims.
7. Warm `https://<api>/api/health/` 60 s before any demo.

| Render env var | Value |
| --- | --- |
| `DJANGO_SECRET_KEY` | `python -c "import secrets; print(secrets.token_urlsafe(50))"` |
| `DJANGO_ALLOWED_HOSTS` | the real Render domain (check the service page for suffixes) |
| `CSRF_TRUSTED_ORIGINS` | `https://<same domain>` — /admin/ 403s without it |
| `CORS_ALLOWED_ORIGINS` | Pages URL (+ `http://localhost:3000` for dev) |
| `POSTGRES_HOST/DB/USER/PASSWORD` | from Neon (SSL is automatic) |
| `GOOGLE_CLIENT_ID` | from step 6 |
| `CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET` | photos; without them photo uploads 503, flows still work |
| `PAYMENT_PROVIDER` | `manual`; customer pays the helper directly using the helper-uploaded UPI QR and both parties attest. Startup rejects any other provider. Need It does not hold, verify, move, or automatically refund funds |
| Razorpay keys and webhook secret | Leave unset for the pilot; do not enable the legacy gateway without a separate approved product and operations plan |
| `ADMIN_EMAIL/ADMIN_PASSWORD` | One-time `ensure_admin` bootstrap for a SASTRA staff account; use a unique temporary password and remove both values after provisioning |

| Pages env var | Value |
| --- | --- |
| `VITE_API_URL` | `https://<actual-render-domain>` (API origin; client appends `/api`; confirm the exact hostname in Render) |
| `VITE_GOOGLE_CLIENT_ID` | same client ID |

## Every deploy after that

Both CI workflows must pass before a PR can merge to protected `main`. Render
API deployment is manual: an authorized maintainer runs GitHub Actions →
**Deploy** on `main`, then verifies the deployed SHA and `/api/health/` in
Render. The environment secret pins the deploy to the workflow's commit.
Cloudflare Pages deployment is separate from the GitHub Actions workflow.
The `need-it` project is connected to GitHub and configured to build `web/`
from `main`; production deployments are disabled until its environment
variables and the release gate are ready. Then enable production deployments
in Pages and verify each Pages deployment. For settings and rollback, see
`deployment-lifecycle.md`.

## Recurring jobs

| Task | How |
| --- | --- |
| Logs | Render dashboard → service → Logs (correlate on `X-Request-ID`) |
| Resolve a report | `/admin/` → Reports → read, set status, blame action feeds trust counts |
| Stuck order | `/admin/` → Requests → filter by status; StatusChange rows = audit trail |
| Verify helper collateral | `/app/admin` → configure the deposit QR, review each submitted transfer reference, and approve/decline with an explanation; never edit a balance directly |
| Review overdue payments | `/app/admin` → reimbursements; queue read lazily creates overdue cases. Verify the direct transfer manually and record a full refund reference plus explanation, or mark awaiting funds/dismiss. Insufficient collateral blocks a full reimbursement |
| Add an admin | `/admin/` → Users → is_staff |
| Gateway payouts (legacy only) | `GET /api/admin/payouts/?status=due` → only for gateway-collected funds; manual UPI creates no platform payout |
| Roll back | Render → Manual Deploy → pick the previous deploy |

## Free-tier limits and what breaks first

| Resource | Limit | Symptom | Fix |
| --- | --- | --- | --- |
| Render hours | 750/mo | suspended until reset | Starter $7/mo |
| Render cold start | 15 min idle | first request ~1 min | expected; warm before demos; UptimeRobot ping |
| Neon storage | 0.5 GB | writes fail | prune old rows; $19/mo |
| SendGrid | 100 emails/day | register emails stop | irrelevant once everyone uses Google sign-in |

**Capacity is unmeasured.** The repository has no production load-test result
that supports a user-count limit or confirms free-tier capacity. Use a small,
invited closed-pilot cohort only after the release gates pass. Record p95 API
latency, error rate, database CPU/connections, and request volume; set or raise
cohort limits only from observed measurements and verified provider quotas.

## Incident cookbook

- **Google button missing on the site** → `VITE_GOOGLE_CLIENT_ID` not set on
  Pages, or the Pages URL isn't in Google JS origins.
- **"Google sign-in is not configured"** → `GOOGLE_CLIENT_ID` missing on Render.
- **Sign-in works locally but not on Pages** → JS origins; origins, not
  redirect URIs (GIS renders the button from the origin).
- **/admin/ login loops or CSRF errors** → `CSRF_TRUSTED_ORIGINS` must match
  the domain exactly, https included.
- **Order stuck `accepted`** → the helper feed lazily releases orders idle
  over 30 minutes when no payment is pending/held; there is no scheduler.
  Stuck with payment `held` = real bug; inspect in /admin/.
- **Payment `pending` but user says they paid** → manual mode needs BOTH sides
  to attest. The state is not proof of transfer. The app does not reverse or
  refund direct UPI payments.
- **Helper cannot accept or receive payment** → check helper registration,
  staff-approved verified collateral (minimum ₹100), customer-payment QR
  upload, order estimate coverage, payment cap, and active deadline. The old
  staff balance-adjustment endpoint is retired; use deposit review.
- **Everything 404s after a web deploy** → Pages needs `web/public/_redirects`
  (already in repo); check it wasn't deleted.

## Demo-day checklist

- [ ] API warmed (health check 60 s before)
- [ ] Signed in with a real SASTRA Google account on the demo device
- [ ] Helper uploads a payment QR and submits collateral; staff verifies and
      approves the deposit before the demo order
- [ ] One full dry-run order: post → accept/propose IST deadline → price w/
      photo → approve → pay by QR → both attest → purchased → OTP handover →
      completed
- [ ] Phone hotspot ready (campus Wi-Fi client isolation breaks same-network demos)

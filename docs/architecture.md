# Need It — Architecture

The system truth as deployed. D15 in `docs/decisions.md` records confirmed
product intent that is not yet fully implemented. Keep shipped behavior and
target requirements distinct; if the code disagrees with a current-behavior
claim here, update this file in the same PR.

## Runtime stack

| Concern | Technology | Notes |
| --- | --- | --- |
| API | Django 5 + DRF, Gunicorn | Token auth (Bearer), no sessions except /admin/ |
| Database | PostgreSQL (Neon free, 0.5 GB) | sqlite fallback only when `POSTGRES_HOST` unset (local) |
| Hosting | Render free web service | 512 MB, sleeps after 15 min idle, no shell |
| Web client | Cloudflare Pages | static build of `web/` |
| Photos | Cloudinary | signed direct uploads from the client; API stores URLs only |
| Email | SendGrid HTTP API | only for the password-register path; Google sign-in needs none |
| Push | none yet | FCM planned with the mobile app |
| Background jobs | none | `sweep_stale_accepted()` runs lazily on every feed read |

Deliberately absent (do not re-add without a reason): Celery/Redis, Docker-in-prod,
Shops module (cut for pilot), unauthenticated admin backdoors (PR #33; mobile founder
ops live at authenticated `/app/admin`, D13), AI model runtime inference in pilot
(D14: anonymized data collection only per `docs/ai-roadmap.md`).

## Monorepo layout

```
web/           Vite + React web client (the only client today)
apps/mobile/   android shell only — the Expo app source is NOT here yet (blocker)
backend/       the entire server: config/ + apps/{users,orders,payments,
               notifications,availability,reports,chat,trust}
docs/          contract docs; docs/archive/ = historical artifacts
render.yaml    Render Blueprint (the whole infra definition)
.github/       backend-ci.yml (prod-config tests), ci.yml (web), deploy.yml (CD)
```

## Auth

**Google Workspace sign-in is the only client path** (D10). The client sends the
Google `id_token`; the server verifies signature, audience, `email_verified`,
and hosted domain `hd ∈ COLLEGE_EMAIL_DOMAINS` (sastra.ac.in in prod), then
auto-creates the account on first sign-in. There are no seeded or demo users.
Password register/login endpoints exist only for backend tests and ops scripts;
the web client does not expose them. `Authorization: Token <key>` on every
call after that.

## The invariants (enforced in code, tested)

1. **Current payment-receipt gate** — an order becomes `purchased` only when
   its single payment record is `held`. With `manual`, `held` records
   customer/helper attestations about a direct UPI transfer; Need It does not
   custody or verify those funds. D15's separate goods-payment and commission
   sequence is not implemented.
2. **Guarded transitions** — every status move is a guarded UPDATE checking the
   expected current status; zero rows affected = conflict, not silent success.
3. **One helper** — accept is atomic; a second accept gets a 409.
4. **Idempotent money** — pay twice and nothing double-charges or regresses;
   webhook events dedupe on `provider_event_id`.
5. **Ownership at the service layer** — every transition checks the actor,
   never the frontend.
6. **Charge actuals** — payments charge confirmed `actual_price` (excluding
   unavailable items) + validated helper fee, never the expected guess.
7. **Audit log** — every transition appends a StatusChange row.
8. **Attested handover** — completion requires the customer's 4-digit OTP
   entered by the helper (5 wrong attempts lock the endpoint).

## Payment provider seam

The state machine never touches a gateway directly. It calls the `PaymentProvider`
interface (`apps/payments/providers.py`); `PAYMENT_PROVIDER` picks the mode.

- **`manual`** — Direct UPI implementation: backend composes a `upi://pay`
  link; customer and helper attest in the app. A QR is not escrow, and `held`
  is not provider verification or platform custody.
- **`razorpay_base`** — Code supports a platform-account payment link and a
  signed webhook that marks payment `held`; this is not the confirmed product
  direction and is not approved for live use by D15.
- **`razorpay_route`** (stub) — Not implemented. Provider documentation lists
  specific account and use-case eligibility requirements; project eligibility
  is unconfirmed. See D15 research. No provider is selected for the target
  product flow.

Helper collateral is currently a staff-set integer, not a held deposit or
custody ledger. The D15 product target requires platform-held collateral at
registration, but no custody, reconciliation, forfeiture, release, or remedy
process is approved or implemented.

## Client doctrine — lean by rule (D11)

Applies to `web/` today and `apps/mobile/` when it lands. The frontend stays
thin; the server stays the only brain.

1. **Server is the only source of truth.** A screen renders API data or a
   loading/empty state — never a local fabrication. Mock data in a production
   build is a bug. (Precedent: the fake profile-save, mock chat list, and mock
   shop portal were all deleted, PR #40.)
2. **One data layer.** Pages fetch only through `web/src/services/api.ts` +
   context. A new screen = one route + typed API methods — not a new state
   system, not ad-hoc fetch calls.
3. **Minimal request surface.** Prefer CRUD on existing resources (list,
   retrieve, create, update) over new bespoke endpoints. State transitions
   (accept / pay / handover) stay as small POST actions — they are events, not
   edits; that is the deliberate exception to CRUD purity.
4. **Poll deliberately, on the smallest set.** Current cadence: chat 3 s (while
   open), orders 5 s, notifications 15 s. Before adding anything faster:
   pause polling on hidden tabs, add jitter. SSE/websockets only if polling
   measurably hurts — see the math below.
5. **Caching rules.** Only GETs are cacheable, and per-user GETs are
   client-private (show-then-revalidate). The CDN (Cloudflare Pages) caches the
   static bundle, never `/api/`. The server may add ETag/Cache-Control on
   shared GETs (the feed) later; clients must tolerate 304.
6. **Delete before adding.** Lean is a subtraction discipline. A screen or
   endpoint with no pilot job gets cut, not hidden.

## Scaling characteristics and limits

- **Scale-out shape.** API requests use shared PostgreSQL state and signed
  uploads go directly to Cloudinary, so the application is designed to avoid
  per-instance business state. This does not establish that the current
  Render/Neon plans, connection budgets, or deployment configuration support
  multiple instances at a given load.
- **Request economics are estimates, not capacity evidence.** Polling at
  12 order reads and 4 notification reads per user per minute would produce
  `16 × concurrent users` requests per minute before chat traffic and other
  actions. No load test or production latency/error measurements currently
  establish a safe user count or prove that this fits a free plan.
- **Scaling decisions:** first measure API latency/errors, database CPU and
  connections, and polling volume at the intended pilot cohort. Change hosting,
  add instances, indexes, caching, or replicas only after a measured bottleneck
  and verified provider limits/budget.

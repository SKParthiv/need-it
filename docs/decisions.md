# Decisions register (ADRs)

One page per decision that cost us something to make. Newest first. When a
decision is replaced, the old entry stays — struck through, pointing at its
successor — because the reasoning is the valuable part.

---

## D16 — Customer-to-helper capability upgrade (2026-12-25)

**Decision:** Customer is the base capability; helper includes all customer
actions plus helper operations. A verified customer can promote to helper by
choosing the delivery-agent sign-in or starting helper enrollment. Promotion
is one-way; portal selection changes navigation, not account authorization.
Only helpers with staff-approved enrollment and at least ₹100 verified
collateral can browse requests or accept work. The server enforces each rule.

**Why:** Students may both request campus errands and deliver them. Requiring a
second account or forcing helpers out of customer actions blocks that use case.
Monotonic promotion preserves helper privileges when the user selects the
customer portal.

**Cost and limits:** Helper enrollment, collateral review, trust checks, and
per-order coverage remain unchanged. The UI portal switch grants no server
privileges; helper actions still require the account's helper capability and
existing enrollment gates.

---

## D15 — Small real-money demo: helper UPI + manually held helper collateral (2026-12-24)

**Decision:** Supersede D12's no-custody pilot rule for a tightly capped demo.
Customers pay helpers directly by a helper-uploaded UPI QR; Need It does not
collect customer payment. Helpers choose a collateral amount of at least ₹100
with no configured maximum, submit the amount and transfer reference, and pay
to an admin-configured deposit QR. Staff verifies receipts in the designated
account and approves or declines each submission with a logged explanation.
Unapproved deposits never count as collateral. Declined helper registration
is disabled with a reason and can be resubmitted.

The demo enforces a ₹50 maximum for the full customer payment (items plus
helper fee). Multiple orders may overlap: each order is checked individually
against the helper's verified collateral, not against an aggregate reservation.
This intentionally permits aggregate exposure above the deposit; any
reimbursement shortfall is queued for staff to resolve. A helper whose
verified balance falls below the ₹100 minimum after a reimbursement cannot
accept or receive payment for new orders until an approved top-up restores the
minimum. Existing orders are not silently cancelled.

Customers select an exact delivery date/time in Asia/Kolkata. A helper accepts
that time or proposes another for customer approval. If the order has no
completed handover OTP by the agreed deadline, API-triggered lazy processing
flags it for staff review; it does not issue an automatic refund. Staff
manually reviews and records a full customer reimbursement, including the
transfer reference and resolution note. The customer need not file a report
for an overdue order to enter the queue.

**Why:** A small, manually operated demo can test direct UPI and helper
accountability without a gateway integration. The platform must not claim
that a transfer or collateral is verified until staff confirms the deposit;
the app does not connect to the account or move money. The ₹50 cap limits
customer exposure for this trial, while the admin queue records the manual
process.

**Cost and limits:** This is a real-funds custody and reimbursement workflow,
even though the customer pays the helper directly. Staff must verify deposits,
manage reimbursements and shortfalls, and reconcile the account. Expired
orders are flagged only when API traffic triggers the lazy sweep; there is no
background scheduler or exact-time alert. Existing application-value
collateral is not proof of money and does not migrate into verified deposits.
The existing `PaymentProvider` abstraction remains the upgrade seam, but
startup accepts only `PAYMENT_PROVIDER=manual`; credentials cannot enable
Razorpay. Do not expand the pilot or describe collateral as a guarantee beyond
this manual process without a separate product, operational, and compliance
review.

---

## D14 — Anonymized errand dataset pipeline for future AI (2026-10-19)

**Decision:** Zero AI model execution in the pilot. The system focuses
exclusively on structured, privacy-preserving instrumentation: logging
anonymized order features into an exportable dataset (Kaggle/Parquet schema)
for future fine-tuning and recommendations. All student PII (roll numbers,
student names, phone numbers, exact room numbers) is de-identified and stripped
at collection time. Details in `docs/ai-roadmap.md`.

**Why:** (1) Campus errand recommendations (dynamic price estimation,
willingness-to-deliver fee ranges, weather-based canteen demand) require high-quality
domain-specific ground truth that does not exist in public models; (2) Running
LLM models in pilot adds latency, inference costs, and prompt-injection risks
without a validated eval set; (3) Clean dataset collection prepares the foundation
for fine-tuned student-assistant models post-pilot at zero runtime cost.

**Cost:** Features requiring AI smarts wait until sufficient anonymized errand
volume (1,000+ orders) is logged.

---

## D13 — Authenticated staff admin portal (/app/admin) (2026-10-19)

**Decision:** The platform provides a responsive, mobile-friendly admin page
inside the React app (`/app/admin`) strictly gated by Django's `user.is_staff`
claim (verified via `/api/me/`). It allows founders to review dispute reports, monitor live orders, and use
staff-only operations from their phones. D15 replaces direct collateral
balance edits with deposit review and adds the overdue reimbursement queue.
Clarifies `userflow-v2.md` §8: the ban was on *unauthenticated dev backdoors*
(such as PR #33), not on legitimate, authenticated staff operations.

**Why:** Django's native `/admin/` is clumsy on mobile phones when founders need
to quickly resolve an urgent campus dispute or approve a helper collateral
deposit between classes. A clean, token-authenticated mobile interface inside
the main app resolves this without compromising security.

**Cost:** One extra frontend route and DRF permission check (`IsAdminUser`) to
maintain.

---

## ~~D12 — Pilot money v3: helper collateral + advance direct UPI (2026-10-19)~~ → superseded by D15 (small real-money demo)

**Decision:** Platform touches zero money. Escrow and Merchant-of-Record (MoR)
via payment links (D9) are replaced for the pilot by **Direct Advance UPI**.
The helper collateral value is application data (default ₹200, staff-adjustable),
not verified funds, custody, insurance, or a customer guarantee:
1. The backend checks a helper's uncommitted application collateral value
   before accepting an order. It does not collect or verify a deposit.
2. Helper proposes actual store prices with shelf photos; customer approves.
3. Customer pays the helper directly in advance via a universal UPI deep link
   (`upi://pay?pa=...&am=...&cu=INR&tn=...` covering FamPay, Google Pay,
   PhonePe, Paytm) and dynamic QR code.
4. Helper verifies credit in their UPI app, marks payment received, and buys
   the items with the customer's advance money (zero cash fronted by helper).
5. Delivery is attested via the customer's 4-digit OTP.
6. There is no implemented customer reimbursement, collateral forfeiture, or
   automatic account ban/report process. The owner must define and verify a
   customer-remedy process before any live-money use.
7. Commission: ₹0 during the pilot to maximize liquidity. Collateral balance
   serves as the seamless deduction seam for post-pilot commission.

**Why over D9 (Merchant of Record):**
(1) **Helpers cannot front cash**: In campus errands, broke student helpers
cannot afford to front ₹300–₹500 of their own money while waiting for escrow
release; advance UPI gives the helper the customer's funds to make the purchase.
(2) **Legal & Banking reality**: RBI PA marketplace regulations require
₹40L–₹5Cr turnover, and a merchant account requires registered business KYC,
tax accounts, and chargeback liabilities that are inappropriate for an early
unincorporated student pilot.
(3) **Universal UPI coverage**: Direct `upi://pay` deep links launch the
student's preferred app natively, including FamPay and student neo-banks,
without gateway transaction fees (~2%).

**Cost:** Staff must maintain the collateral value manually. It does not prove
that money is held or available to reimburse a customer.

**Phase 0 implementation caveat:** The current backend stores a staff-set
collateral balance and records manual UPI attestations; it does not collect or
verify deposits, transfer refunds, forfeit collateral, reimburse customers, or
automatically ban/report a helper. The `refunded` state in manual mode is only
an application record, not proof that money was returned. No customer remedy
is operationally implemented. Do not represent collateral as a guarantee or
run a live-money pilot until the owner defines and verifies the manual
dispute, refund, and enforcement process.

The current QR is a helper-directed UPI intent for the approved item cost plus
helper fee. It is not a payment-gateway QR: Need It does not receive or hold
the transfer. `PaymentProvider` remains the upgrade seam, but runtime settings currently
reject every provider except `manual`; gateway credentials alone cannot
activate checkout. A gateway requires a separate approved product, compliance,
custody, refund, and operations plan before a future release.

---

## D11 — Lean-client doctrine: minimal API surface, poll small, delete first (2026-10-15)

**Decision:** The frontend stays thin and the API surface stays small by
rule, not by taste. The six rules live in `architecture.md` → "Client
doctrine": server is the only source of truth (mock data in prod = bug); one
data layer (`api.ts` + context); CRUD on existing resources before new
endpoints, with state transitions as the deliberate POST exception; polling
capped at chat 3 s / orders 5 s / notifications 15 s (pause hidden tabs
before anything faster); only GETs cacheable, per-user data client-private,
CDN never caches `/api/`; and delete-before-adding as the default move.

**Why:** Two free-tier servers and a 0.5 GB database are the whole budget.
Every endpoint, poll, and mock surface is load and confusion we pay for
forever. Stateless tokens + external uploads + no sessions mean the app
already scales horizontally — the doctrine's job is to not squander that.

**Cost:** Features sometimes wait for the right CRUD shape instead of
getting a quick bespoke endpoint. That's the point.

---

## D10 — Google Workspace is the only sign-in; no seed accounts (2026-10-15)

**Decision:** The web client offers exactly one way in — "Continue with
Google" on a SASTRA Workspace account (server verifies signature, audience,
`email_verified`, and `hd` domain). The email/password form was removed from
the client; legacy email/password endpoints return `410 Gone`. Seed/demo
accounts are banned everywhere: `seed_test_accounts.py` deleted, production
database purged of all fake users. First sign-in auto-creates the verified
account.

**Why over password registration:** Real accounts only — every order maps to
a real student; no verification-email dependency (SendGrid becomes
irrelevant); no shared demo credentials in a public repo (which already
caused one incident in PR #33).

**Cost:** Nobody can "just try it" without a sastra.ac.in Google account —
that friction is the intended gate. Google outage = no sign-in; accepted.

---

## ~~D9 — Pilot money v2: merchant of record via Razorpay payment links (2026-10-14)~~ → superseded by D12 (helper collateral + advance direct UPI)

**Decision:** The platform **collects** the customer's payment (merchant of
record on a BASE Razorpay account — payment links into the platform's bank
account). Flow: helper accepts → helper reaches the shop and posts price
evidence photos → customer approves prices → customer pays the secure link
(item cost + chosen fee) → **only then** the helper buys → OTP handover →
payment flips to released → founder settles the helper's payout manually
(UPI, UTR recorded) from the payout console. The ONLY thing that marks a
payment `held` is Razorpay's signed webhook — the app never takes the
customer's word for it. Supersedes D7's "platform touches zero money" for
the pilot. `PAYMENT_PROVIDER=razorpay_base` on Render; `manual`
(direct-UPI) stays as the demo/fallback provider.

**Why the reversal:** D7's direct-UPI pilot had no money-side leverage — a
paid-but-ghosts helper left the customer with only social recourse, and
"helper never fronts cash" rested on the helper honestly confirming
receipt. Merchant of record makes both structural: money is provably in
before the helper spends a rupee, and the OTP is what unlocks the helper's
payout. Razorpay Route (true splits) remains RBI turnover-gated (D4) — a
base account collecting into our own bank account is the legal mode until
then, and manual UPI settlement is what founders already do informally.

**Cost:** (1) Founder becomes the payout desk — every completed order is a
manual UPI settlement with a UTR (the console makes it one screen).
(2) Gateway fee (~2%) is absorbed by the platform in pilot —
`PLATFORM_CUT_PER_ORDER=0` on Render; the flat ₹2 cut built into the payout
ledger is a one-line env flip when volume justifies it. (3) Refunds on
cancel-after-payment are manual (Razorpay dashboard). (4) New ops surface:
webhook URL + secret, key rotation.

**What did NOT change:** the order/payment state machines (states are
identical — only WHO holds the money changed), the held-before-purchase
gate, the OTP handover, the trust system.

---

## D8 — "Ask NEEDIT" AI assistant: deferred to post-pilot (2026-10-14)

**Decision:** The Gemini-based campus assistant (PR #33, closed unmerged)
is **not in the pilot**. The architecture that was proposed is recorded so
the post-pilot build doesn't re-litigate it: client-side Firebase AI Logic
(browser → Gemini Developer API directly, no backend proxy), Firebase
client key gated by App Check + reCAPTCHA Enterprise, model name in env,
system prompt tuned to campus rules (veg-only, 13 delivery spots, fee
range, photo/UPI/OTP security model). The backend is untouched by design.

**Why deferred:** (1) no usage data to evaluate or tune against — shipping
an LLM feature with zero evals is guessing; (2) a third platform console
(Firebase project + App Check + reCAPTCHA) joins a pilot stack that just
got *simpler* (D7); (3) prompt-injection and hallucinated-campus-facts
surface with no moderation budget; (4) the pilot spine (auth → order →
chat → pay → OTP handover) isn't live-tested end-to-end yet — that comes
first. The pilot's Q&A need is covered by the pinned FAQ.

**Revisit when:** pilot has real order volume and ≥50 real "would have
asked the AI" questions collected from the report thread / support chat —
that corpus is the eval set. Then ship it exactly as designed above
(client-side, App-Check-gated, zero backend surface).

---

## ~~D7 — Pilot money: direct UPI customer→helper, no commission yet (2026-10-12)~~ → superseded by D9 (merchant of record)

**Decision:** The pilot platform touches **zero money**. After price
approval, the customer pays the helper directly (UPI QR rendered from the
helper's `upi_id`); the helper confirms receipt, then shops. No Razorpay,
no KYC, no commission in v1. The planned commission (flat ₹2 per order,
charged to the *helper* via Razorpay) is deferred to a post-pilot launch —
it reuses the existing provider seam (`RazorpayBaseProvider`, PR #22).
Supersedes the collection half of D3 for the pilot; the OTP handover and
payout ledger stay.

**Why:** RBI rules price gateway escrow out of reach (D4), and collecting
order money through the platform adds KYC, webhooks, and refund handling to
a launch that needs none of them. Direct UPI matches how students already
pay each other, costs ₹0, and the helper-confirms-before-shopping step
keeps "helpers never front cash" true without any platform in the middle.

**Cost:** The platform has no money-side leverage — a helper paid-but-ghosts
case has no refund rail. Enforcement is entirely social: the trust system
(problem-count blocks, admin-tunable thresholds). Accepted consciously for
pilot scale; revisit at commission launch.

---

## ~~D6 — Email provider: SendGrid, not Brevo (2026-10-12)~~ → superseded by Google Workspace-only sign-in

**Historical decision (retired):** Verification emails went through SendGrid's HTTP API
(`SENDGRID_API_KEY`, 100/day free, single-sender Gmail verification). The
Brevo branch stays in settings as a fallback, but the default and the docs
pointed at SendGrid. Neither provider is configured or used now: account
creation and student verification happen through the SASTRA Google Workspace
ID-token flow. Legacy email/password endpoints return `410 Gone`.

**Why:** First production deploy: Brevo risk-flagged the account (signup
from a shared campus IP) and applied a **mandatory IP allowlist to API
keys** — every call 401'd, and Render free's egress IPs are dynamic so they
can never be allowlisted. An IP-restricted email key and a Render-hosted app
are structurally incompatible. SendGrid has no such restriction on free.

**Cost:** 100/day vs Brevo's 300/day — a 200-user launch spreads across two
evenings instead of one. Acceptable.

---

## D5 — Handover proof is a customer-shown OTP, helper-entered (2026-10-12)

**Decision:** A 4-digit OTP is born at `mark_purchased`. It renders in the API
**only to the customer**. The helper completes the handover by entering that
code; the server judges it (constant-time compare, 5 wrong attempts lock the
endpoint, founder unlocks via `/admin/`). A correct code is one guarded
transition: `purchased → handed_over`, payment released, order completed,
payout created.

**Why:** Single attestation beats the old double-confirm (both sides POST a
shared code) because it maps to the physical reality: the code crossing the
room IS the items crossing the room. It also matches the Rapido/Swiggy
pattern every Indian student already knows.

**Cost:** A customer who never shows the code blocks completion — by design;
that's the dispute path, not a bug.

---

## D4 — Price approval is evidence-based; photos go straight to Cloudinary (2026-10-12)

**Decision:** The helper attaches a shelf/receipt photo when proposing an
item price (`evidencePhotoUrl`); the customer approves prices they can see.
Uploads are browser→Cloudinary with a short-lived server signature — the API
never proxies bytes. `propose-price` only accepts URLs under our
`res.cloudinary.com/<cloud>` prefix; a foreign URL is not evidence.

**Why:** "The price changed, trust me" is where campus errands go to die.
Photo evidence makes approval a 2-second glance instead of an argument.
Signed direct uploads keep storage/bandwidth on Cloudinary's free tier.

**Cost:** Without `CLOUDINARY_*` env vars the feature is off (signature
endpoint 503s) and prices still work — degradation is graceful by design.

---

## D3 — Money: Merchant of Record on a base Razorpay account (2026-10-12)

**Decision:** The platform collects the customer's payment (Razorpay Payment
Link per order, `PAYMENT_PROVIDER=razorpay_base`) into the platform's bank
account, and owes the helper a payout settled by founders (admin console,
UPI deep link, UTR recorded). Platform cut: **₹2 flat per order**, clamped to
the helper fee.

**Trust model:** only the signed webhook (`payment_link.paid`, HMAC-SHA256,
event-id deduped) marks money `held`. Release at handover is a ledger flip —
the money is already ours. Refunds mirror capture state (`pending` = local
flip, `held` = gateway refund).

**Why not Route (true gateway escrow):** RBI's Sept 2025 PA guidelines
require ₹40L domestic turnover (GST-3B) or ₹5L export for marketplace
settlement products — enforced Jan 1 2026, every licensed aggregator. A
zero-revenue pilot cannot legally have gateway escrow. A **base** account
(collect to one bank account) is available to us as individuals
(PAN + Aadhaar + savings, ~3-4 working days).

**Supersedes:** the PRD's escrow chapter and the manual-UPI double-confirm
pilot. `ManualUPIProvider` remains for demos and as the zero-dependency
default; Route stubs remain as the marked seam for the ₹40L future.

**Cost:** We are the merchant of record — refunds, disputes, and the money's
paper trail are our problem now. That's the price of collecting legally.

---

## D2 — Deploy: Render free + Neon free + Cloudflare Pages (2026-10-11)

**Decision:** API on Render free (750 instance-hrs/mo, sleeps after 15 min
idle — warm before demos), Postgres on Neon free (0.5 GB, SSL required),
static web on Cloudflare Pages. ~~Email via Brevo HTTP API (300/day free)~~
→ superseded by D6 (SendGrid). Render free **blocks outbound SMTP**, so
Gmail SMTP would have silently failed. ₹0, no card.

**Why over Fly/Railway:** Railway = $5 trial then ~$1/mo credit (dies in
days); Fly has no free tier at all (7-day trial, card required after).
Render is the only real ongoing free tier.

**Cost:** Cold starts. Mitigation: UptimeRobot pings `/api/health/`; upgrade
path is Render Starter ($7) or the Oracle Always Free VM + Docker Compose.

---

## D1 — No Celery/Redis in the pilot (2026-10-11)

**Decision:** The Celery scaffold (zero tasks wired) was deleted. The one
periodic job — returning stale accepted-unpaid orders to the feed — runs as a
lazy sweep on every feed read (`sweep_stale_accepted`).

**Why:** A broker + worker is two more free-tier services to babysit for a
job that fits in a 5-line query at read time.

**Revisit when:** push notifications (FCM fan-out) or anything genuinely
background arrives — that's a real queue's job.

# Need It — User Flow & Backend Contract (v2, pilot)

**Read this first if you are building any client (mobile app or web).**
This document is written to be machine-readable: every screen action maps
to an exact API call, every state has an exact string, every rule names its
enforcement point. If something here disagrees with the code, the code is
wrong — file it. Supersedes the archive/ artifacts (mindmap HTML, PRD PDF, design brief PDF — kept as history there).

Ground rules:
1. **The server owns all state.** Clients render state and POST intent;
   they never infer transitions. If the API rejects it, it's impossible.
2. **Customer payments go directly to the helper** using the helper's uploaded
   UPI QR. Need It does not collect or transfer customer funds (D15).
3. All API paths below are relative to `https://<API>/api/`. Auth header:
   `Authorization: Token <token>` (DRF token), except where marked public.

---

## 1. Actors

| Actor | How they're created | What they do |
|---|---|---|
| **Customer** | Google sign-in with `role: "customer"` | Posts errand requests, approves prices, pays helper directly in advance, shows the OTP |
| **Helper** | Google sign-in with `role: "helper"` or verified customer upgrade | All customer actions, plus helper enrollment, approved request feed, accepting and fulfilling requests |
| **Founder/admin** | `ensure_admin` command | `/app/admin` staff console & Django `/admin/`: deposit QR, collateral deposit decisions, overdue reimbursements, disputes, trust thresholds, OTP unlocks |

Roles are capability levels: helper includes customer capabilities. A verified
customer can upgrade to helper during sign-in or helper enrollment. Upgrades
are one-way; choosing the customer portal does not downgrade a helper account.
The portal switch changes navigation only. The server owns authorization.
Helper enrollment and staff-approved collateral remain required before helpers
can browse requests or accept work.

## 2. Auth (Google-first)

**Primary: Google sign-in.** SASTRA email is Google Workspace, so every
student already has a Google account on their roll address
(`<roll>@sastra.ac.in`).

1. Client runs the Google sign-in flow, obtains an **ID token** (JWT).
2. `POST /api/auth/google/` `{ "id_token": "..." }` (public).
3. Server verifies the token against Google's certs, requires
   `email_verified` and the hosted domain `hd == sastra.ac.in`
   (`COLLEGE_EMAIL_DOMAINS`). A verified Google sign-in **is** student
   verification — the account is born `is_verified_student: true`.
4. Response: `{ token, user }` — first-time sign-ins get the account
   created from the Google profile (role from the request body).

There is no password registration or email-code fallback. Legacy email-auth
endpoints return `410 Gone`; use the Google Workspace flow above.

Profile: `GET/PATCH /api/me/` — `hostel_block`, `pickup_point`. Helper
enrollment status is returned by `GET /api/helper-registration/`.

## 3. The order lifecycle (the spine)

States: `open → accepted → purchased → handed_over → completed`
(+ terminal `cancelled`). Full transition table: `state-machine.md`.

| # | Actor | Screen action | API call | Resulting state |
|---|---|---|---|---|
| 1 | Customer | Post errand: items (name, qty, expected price), exact IST `needed_by`, `pickup_point` | `POST /api/requests/create/` | `open` |
| 2 | Helper | Browse feed of open requests (only after staff approval, with at least ₹100 verified collateral covering the estimate plus minimum fee) | `GET /api/feed/` | — |
| 3 | Helper | Accept the requested time, or propose a different future IST deadline | `POST /api/requests/<id>/accept/` or `POST /api/requests/<id>/propose-deadline/` | `accepted` or `deadline_proposed` |
| 4 | Helper | Per item: propose actual price **with a shelf/receipt photo** | photo: §5, then `POST /api/requests/<id>/items/<item_id>/propose-price/` | `accepted`, prices `pending` |
| 5 | Customer | See photos + prices, approve (or reject → helper revises) | `POST .../items/<item_id>/approve-price/` | all items approved → order payable |
| 6 | Customer | **Prepare direct helper UPI payment (D15)**: start the payment record, scan the helper-uploaded QR, send the transfer in the UPI app, then explicitly confirm it was sent. The full total must be ≤₹50 | `POST /api/orders/<id>/pay/`, then `POST /api/orders/<id>/confirm-payment/` | payment `pending`; customer's attestation is recorded |
| 7 | Helper | Checks the actual UPI account, then confirms receipt. Need It records both parties' attestations; it does not verify or hold the transfer | `POST /api/orders/<id>/confirm-payment/` | payment `held` only after both attest |
| 8 | Helper | Shop using customer's advance money, then mark purchased — **the OTP is born here** | `POST /api/requests/<id>/mark-purchased/` | `purchased` |
| 9 | Customer | Meet the helper, **show** the 4-digit OTP (rendered only to the customer) | `GET /api/requests/<id>/` | — |
| 10 | Helper | Enter the OTP | `POST /api/requests/<id>/confirm-handover/` `{code}` | `handed_over → completed`; payment record becomes `released`, collateral uncommitted |

Rules the backend enforces (clients must respect, never duplicate):
- A helper must upload their payment QR and submit at least ₹100 collateral
  with a transfer reference. Only staff approval credits verified collateral.
- Helper must be approved and hold verified collateral of at least ₹100 and
  at least the request estimate plus the minimum fee to accept. Each order is
  checked independently; overlapping orders do not reserve or aggregate funds.
- Exactly one helper can accept (guarded write; race loser sees 409).
- `held` payment (customer and helper attestations) is the hard gate for
  `mark-purchased`. In manual mode it is an application state only; Need It
  does not hold, verify, or move the transferred funds.
- Direct customer payment is capped at ₹50 total (items plus helper fee).
- Helpers can propose a different future delivery time; the customer must
  approve it before the order is accepted at that time. The deadline cannot
  change after payment starts.
- An overdue accepted/purchased order with a pending/held payment is lazily
  added to the staff reimbursement queue when that queue is read. Staff may
  record a full reimbursement, an awaiting-funds status, or a dismissal with
  an explanation. Full reimbursement requires sufficient verified collateral
  and a transfer reference; it deducts collateral. Falling below ₹100 freezes
  new orders until an approved top-up.
- Staff manually verifies deposit and reimbursement transfers. The app does
  not connect to bank accounts or move funds. These records are not proof that
  a transfer happened; do not describe collateral as insurance or a guarantee.
- Handover OTP: Wrong OTP × 5 → handover endpoint locks; admin unlocks.
- Payment timeout: an accepted order idle beyond `PAYMENT_TIMEOUT_MINUTES`
  (30) without a pending/held payment returns to `open` when the helper feed
  is read; there is no background scheduler.
- Cancellation: customer cancels free before `purchased`; after that it's
  a dispute (helper-agreement path). Cancels and flakes feed the trust
  system (§7).
- Zero commission in pilot (`PLATFORM_CUT_PER_ORDER=0`).

## 4. Chat (per order, both participants)

`GET/POST /api/orders/<id>/messages/`. Text and **image attachments** use
the Cloudinary direct upload pipe (§5). Chat exists from `accepted` onward;
it is the coordination surface. **Chat is the center of the order UI**:
state changes surface as cards in the thread, and the payment moment lives
here too — a server-posted **payment card** message (type `payment_card`)
appears when prices are approved (§3 step 6).

**Payment card payload (D15: helper QR mode).** The card arrives as
a chat message with `isSystemNotice: true` and a `card` object:

```json
{
  "type": "payment_card",
  "orderId": 14,
  "payMode": "upi_qr",
  "itemCost": 25,
  "feeMin": 20,
  "feeMax": 50,
  "suggestedFee": 20,
  "maximumTotal": 50,
  "currency": "INR",
  "helperQrUrl": "/api/orders/14/helper-qr/",
  "note": "Need It order #14"
}
```

- `payMode: "upi_qr"`:
  - The customer starts the payment record first. An authenticated order
    participant can then load the helper-uploaded QR through `helperQrUrl`.
  - The QR is a static image, not a payment link or provider-generated
    transaction QR. The customer must verify the payee and amount in their
    UPI app before sending.
  - Customer creates the payment record, sends the UPI transfer, then taps *"I've sent payment"*. The helper checks their UPI account and taps *"Confirm receipt"*. The API persists each attestation; once both exist, payment becomes `held` and unlocks `mark-purchased`.
  - `held` and `released` describe application records only. They are not gateway confirmations, custody, or proof that funds moved.
  - Cancellation can change the app's payment record but cannot reverse a direct UPI transfer. There is no automatic refund.
- A repriced re-approval posts a fresh card — **the latest card wins**. Missing helper QR or collateral prevents payment.

## 5. Photos (Cloudinary, direct upload)

Our API **never proxies image bytes**. Flow for any photo (price evidence,
chat attachment):

1. `GET /api/uploads/signature/` (auth) → `{ signature, timestamp, api_key,
   cloud_name, folder }`.
2. Client uploads the file **directly to Cloudinary** with those params.
3. Client stores/posts only the returned **URL** (e.g. `evidencePhotoUrl`
   on the item, or a chat attachment).

If Cloudinary keys aren't configured, the signature endpoint answers 503 —
clients should hide photo buttons and let flows continue without photos.
Works identically on mobile (camera) and web (file picker).

## 6. Notifications

`GET /api/notifications/` · `POST /api/notifications/<id>/read/`.
Events emitted at: accepted, price proposed/approved, payment confirmed,
purchased, handover completed, item-unavailable, order auto-released,
cancel. Poll on screen focus; FCM push is post-pilot.

## 7. Trust system (v1)

Two mechanisms, one goal: bad actors lose access, automatically and
transparently.

**Ratings (both directions).** After `completed`, customer rates helper
and helper rates customer (1–5 + optional note) via
`POST /api/orders/<id>/rate/`. Ratings are reputation data — displayed,
averaged, never the block trigger.

**Problem counts (the block trigger).** A *problem* = a confirmed report
against you, or a flake event (helper releasing after price approval,
post-accept cancellation). Reports: `POST /api/reports/`; admins confirm
or dismiss in `/admin/`. When your confirmed-problem count crosses the
threshold, you're **blocked**: helpers can't accept, customers can't post
(403 with reason + appeal path via report thread).

**Thresholds are admin-tunable, not constants** — a `TrustPolicy` row
edited in `/admin/` (e.g. helper block at 3 problems, customer block at 3,
min orders before enforcement 1). The pilot's job is to find the sweet
spot; expect these numbers to move. Admins can always unblock manually.

**Helper Collateral (D15).** Helpers submit a deposit amount and transfer
reference after uploading their own payment QR. Staff verifies the transfer
in the designated account, then approves or declines with an explanation.
Only approved deposits increase the verified balance. Reimbursements are
manual, full-amount-only, and recorded with a transfer reference. Overdue
cases are created lazily when staff reads the queue; there is no scheduler
or exact-time alert.

## 8. What NOT to build (pilot)

- **No payment-gateway / merchant-of-record UI.** Payment is direct helper
  UPI using the helper-uploaded static QR; the ₹50 total cap and manual staff
  reimbursement process are demo-only controls (D15).
- **No unauthenticated dev backdoors or admin bypasses** (PR #33). Mobile
  founder operations use the authenticated `/app/admin` staff view, strictly
  gated by Django's `user.is_staff` check (D13).
- **No AI runtime execution in pilot.** Errand data is de-identified and logged
  for post-pilot dataset training only (D14, see `docs/ai-roadmap.md`).
- No email-verification UI as the primary path (Google sign-in covers it).
- No shops module, no parcel-desk staffing, no COD.

## 9. Client surfaces

| Surface | Stack | Scope |
|---|---|---|
| Mobile app (primary) | Expo / React Native (`apps/mobile/`) | Everything above |
| Web | Vite + React (`web/`) | Same API; photos via file picker; company pages are static |

Same API, same states, same rules. Any client-specific divergence is a
bug against this document.

## 10. Status vocabulary (exact strings)

Order: `open deadline_proposed accepted purchased handed_over completed cancelled` ·
Payment: `none pending held released failed refunded` ·
Price approval: `pending approved rejected` ·
Report: `open confirmed dismissed` ·
Rating: integer 1–5.

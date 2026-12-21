# Need It — User Flow & Backend Contract (v2, pilot)

**Read this first if you are building any client (mobile app or web).**
This document records the confirmed product target and the current API
contract. Target requirements are not claims that the current backend supports
them; see `api-reference.md` for verified implementation gaps. Supersedes the
archive/ artifacts (mindmap HTML, PRD PDF, design brief PDF — kept as history there).

Ground rules:
1. **The server owns all state.** Clients render state and POST intent;
   they never infer transitions. If the API rejects it, it's impossible.
2. **Money flows are distinct.** Platform-held helper collateral is confirmed
   product intent, but is gated from implementation and live use until a viable
   legal and operational custody design is approved. Customer payment for
   purchased goods and helper commission are separate from collateral.
   Provider-managed goods settlement is unconfirmed; QR/direct payment is
   off-platform and not escrow. See `decisions.md` D15.
3. All API paths below are relative to `https://<API>/api/`. Auth header:
   `Authorization: Token <token>` (DRF token), except where marked public.

---

## 1. Actors

| Actor | How they're created | What they do |
|---|---|---|
| **Customer** | Google sign-in (or register) with `role: "customer"` | Posts requests, negotiates with eligible helpers, pays for goods after purchase proof, proposes and pays the helper commission, shows the OTP |
| **Helper** | Same, `role: "helper"` | Registers with platform-held collateral as the product target (not currently implemented); gets tag-ranked recommendations, chats with eligible customers, accepts only requests below collateral, posts purchase proof, attests commission receipt, enters the OTP |
| **Founder/admin** | `ensure_admin` command | `/app/admin` staff console & Django `/admin/`: disputes, staff-maintained collateral values, trust thresholds, OTP unlocks; no collateral custody ledger |

One account = one role, chosen at sign-up. A person who wants both makes
two accounts (two roll emails is impossible by design — one email = one
account).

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

Fallback (kept working, not the primary UX): password register/login
(`auth/register/`, `auth/login/`) with email-link verification
(`auth/verify/`, `auth/resend-verification/`).

Profile: `GET/PATCH /api/me/` — `upi_id` (helpers must set this to get
paid), `hostel_block`, `pickup_point`, `collateral_balance`.

## 3. The order lifecycle (product target)

States: `open → accepted → purchased → handed_over → completed`
(+ terminal `cancelled`). Full transition table: `state-machine.md`.

| # | Actor | Product action | Current API support |
|---|---|---|---|
| 1 | Customer | Post request with items, `needed_by`, and `pickup_point` | `POST /api/requests/create/` |
| 2 | Helper | See open requests recommended/ranked by tags; tags do not gate acceptance | `GET /api/feed/` currently returns open requests without tag ranking |
| 3 | Customer + eligible helper | Chat while the request is open if the helper is capable of accepting it; keep the same thread after acceptance | Current messages API requires the helper already be assigned; pre-acceptance eligibility chat is not implemented |
| 4 | Customer + helper | Set and verify goods and commission amounts together in chat; customer proposes the commission. Whether the helper sees that proposal in a structured UI remains undecided | Current API has structured item-price proposal/approval, not chat-based agreement; no separate commission proposal API |
| 5 | Helper | Accept the negotiated request only when its amount is **strictly below** registered helper collateral | `POST /api/requests/<id>/accept/` currently checks a staff-maintained balance and allows equality; custody and registration funding are not implemented |
| 6 | Helper | Purchase the goods and post purchase proof in chat | No purchase-proof message contract or payment gate is implemented |
| 7 | Customer | Pay the goods cost after seeing purchase proof. Provider-managed marketplace settlement is an option only if provider/account/use-case eligibility is confirmed; otherwise pay the helper directly by QR/UPI, which is not escrow | Current payment API combines item cost and helper fee in one payment record and does not model this sequence |
| 8 | Customer | Pay the helper commission separately | No separate commission-payment state or endpoint |
| 9 | Helper | Attest that the commission was received; this is an attestation, not provider verification unless a trusted provider status is confirmed | No separate commission-receipt attestation is implemented |
| 10 | System | Make OTP available only after the helper's commission-receipt attestation; helper enters it at handover | Current API creates OTP at `mark-purchased`, before the target commission sequence |

These target actions are not all mapped to existing order or payment states.
Do not treat the current `purchased`, `held`, or `released` values as proof
that separate goods and commission payments have occurred.

Current backend behavior and product gaps:
- Product target requires the request amount to be strictly below registered
  collateral. Current backend permits equality and uses a staff-maintained
  balance; custody at registration is not implemented.
- Exactly one helper can accept (guarded write; race loser sees 409).
- Current `held` payment is the gate for `mark-purchased`. Manual mode records
  two party attestations; it does not verify a transfer. This is not the
  confirmed target ordering.
- The backend does not implement collateral funding, custody, segregation,
  reconciliation, release, forfeiture, customer reimbursement, or automatic
  bans. Multiple-order reservation rules are also unresolved. These gates
  block implementation/live use of platform-held collateral.
- Handover OTP: Wrong OTP × 5 → handover endpoint locks; admin unlocks.
- Current payment timeout: no payment within `PAYMENT_TIMEOUT_MINUTES` (30) of
  price approval → order auto-returns to `open`, helper cleared, both
  notified (sweep runs on feed reads).
- Cancellation: customer cancels free before `purchased`; after that it's
  a dispute (helper-agreement path). Cancels and flakes feed the trust
  system (§7).
- No platform commission is confirmed. The helper's negotiated commission is
  a separate direct payment in the target flow; its receipt is not yet modeled.

## 4. Chat (eligible customer-helper pair)

`GET/POST /api/orders/<id>/messages/`. Text and **image attachments** use
the Cloudinary direct upload pipe (§5). Product target allows chat only
between a customer and a helper eligible to accept that customer's open
request. The same conversation continues after acceptance. Current API access
is limited to the customer and already-assigned helper; it does not implement
pre-acceptance eligibility chat. The completed conversation is read-only.

**Current payment card payload (not the target payment design).** The card is
posted after all available item prices are approved. It arrives as a chat
message with `isSystemNotice: true` and a `card` object:

```json
{
  "type": "payment_card",
  "orderId": 14,
  "payMode": "upi",
  "itemCost": 95,
  "feeMin": 20,
  "feeMax": 50,
  "suggestedFee": 20,
  "currency": "INR",
  "note": "Need It order #14",
  "upiId": "student1@upi",
  "upiDeepLink": "upi://pay?pa=student1%40upi&pn=Example+Helper&am=115.00&cu=INR&tn=Need+It+order+%2314",
  "helperName": "Example Helper"
}
```

- Current code uses `payMode: "upi"` for the manual provider and `"gateway"`
  for the platform-settled provider. The card contains an item cost and fee
  range; `/pay/` creates one payment combining item cost and helper fee.
- In manual mode, the UPI deep link/QR identifies a direct payment route. It is
  not escrow or proof of transfer. The app's payment status is an attestation;
  no trusted provider confirmation exists for a QR transfer.
- A repriced re-approval posts a fresh card — **the latest card wins**. If the
  helper has no `upi_id`, a warning card prompts them to add one. This current
  card does not implement separate goods payment and commission receipt.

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

**Helper collateral (product target; D15).** The platform-held balance at
registration is intended to gate acceptance, with the request amount strictly
below the registered balance. The API currently stores a staff-maintained
number, permits equality, and does not prove custody. Funding, segregation,
reconciliation, release, forfeiture, refunds/remedies, and concurrent-order
reservation rules remain open gates. No live use or implementation until a
viable legal and operational design is approved.

## 8. What NOT to build (pilot)

- No provider, escrow service, or new payment integration is selected.
  Provider-managed settlement for goods is conditional on verified
  provider/account/use-case eligibility. QR/direct helper payment remains a
  non-escrow fallback; do not call it verified without trusted provider
  status.
- No platform-collected commission is confirmed. Helper commission is
  negotiated separately in chat; customer proposes it, helper visibility
  remains undecided, and a separate receipt state is not implemented.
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

Order: `open accepted purchased handed_over completed cancelled` ·
Payment: `none pending held released failed refunded` ·
Price approval: `pending approved rejected` ·
Report: `open confirmed dismissed` ·
Rating: integer 1–5.

These are current API values. They do not yet represent distinct goods-payment
and helper-commission flows or the target OTP timing.

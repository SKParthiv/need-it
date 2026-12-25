# Need It — Order State Machine (the contract)

This is the one page both founders build against. The backend enforces it
(`backend/apps/orders/`), the app renders it. Nothing here changes without
everyone agreeing.

## Order states

`open → accepted → purchased → handed_over → completed`

`deadline_proposed` is a temporary state; `cancelled` is a separate end
state, reachable per the table below.

## Transitions

| From | To | Trigger | Guard |
|---|---|---|---|
| open | accepted | Helper accepts | Atomic `UPDATE ... WHERE status='open'` + helper enrollment approved, verified collateral ≥₹100 and covers estimate plus minimum fee — exactly one helper wins; loser gets 409 |
| open / accepted | deadline_proposed | Helper proposes a different future deadline | Only the assigned helper may propose for an accepted order; the proposal is not active until customer approval; no payment may have started |
| deadline_proposed | accepted | Customer approves the proposal | Proposed deadline becomes the active deadline |
| deadline_proposed | open | Customer declines the proposal | Helper is cleared and request returns to the feed |
| accepted | open | Helper releases, **or** lazy timeout sweep runs on a feed read | Only before purchase and without a pending/held payment; helper is cleared |
| accepted | purchased | Helper marks purchased | **Gate: payment must be `held`** (advance received by helper) — helper never fronts cash |
| accepted | cancelled | Customer cancels before purchase | Manual UPI records refund state only; it does not execute or verify an off-platform transfer |
| deadline_proposed | cancelled | Customer or assigned helper cancels | No payment can have started while a deadline proposal is pending |
| purchased | handed_over | Helper enters the customer's 4-digit OTP | Single attestation — the customer SHOWS it, the helper ENTERS it |
| purchased | cancelled | Customer cancels **with helper agreement** | Dispute path |
| handed_over | completed | Handover validated | Mechanical — releases payment record and uncommits helper collateral |
| completed / cancelled | — | terminal | No further transitions |

Any transition not in this table is impossible: the service layer rejects it,
and the guarded write means a stale or double action can never corrupt state.

## Payment sub-machine (parallel, gates the order machine)

`none → pending → held → released` · `pending → failed` · `held → refunded`

**Pilot semantics (D15): helper-uploaded UPI QR.**
After the customer approves actual prices, the chat shows a helper-directed
static QR. The total (approved item cost plus helper fee) must not exceed ₹50:
1. `POST /api/orders/<id>/pay/` creates a `pending` payment record and
   unlocks the authenticated QR endpoint. It does not send money or confirm
   that the customer paid.
2. The customer sends the transfer using their UPI app, then calls
   `POST /api/orders/<id>/confirm-payment/` to attest that it was sent.
3. The helper checks their own UPI account, then calls the same endpoint to
   attest that it was received. The record becomes `held` only after both
   attestations; Need It does not verify, hold, or move funds.
4. `held` unlocks `accepted → purchased`. The helper uses the advance received
   directly in their UPI account to purchase items.
5. At handover, the helper enters the customer's 4-digit OTP. The payment
   record becomes `released`, the order becomes `completed`, and collateral is
   uncommitted. No money is released by Need It.
6. Cancellation can change the application record to `refunded`, but cannot
   reverse a direct UPI transfer. No automatic refund occurs.
7. Zero commission in pilot (`PLATFORM_CUT_PER_ORDER=0`).

| Payment event | Effect on order |
|---|---|
| `held` (both sides attest; UPI transfer is off-platform) | Unlocks `accepted → purchased`; not proof of transfer or platform custody |
| `failed` | Order stays `accepted`; customer retries |
| Timeout (accepted order idle over `PAYMENT_TIMEOUT_MINUTES`, no pending/held payment) | On a feed read, order returns to `open` and helper is cleared; no scheduler runs |
| OTP confirmed | Payment record changes to `released` → order `completed`; no funds move through Need It |
| Cancel after direct transfer | Application record may say `refunded`; no transfer or automated reimbursement occurs |
| Deadline passes for accepted/purchased order with pending/held payment | When staff reads the reimbursement queue, a case is created lazily; no scheduler or exact-time alert |
| Staff records full reimbursement | Requires verified collateral ≥ the full payment; staff records the transfer reference and explanation; collateral is deducted and new orders freeze below ₹100 |
| Insufficient collateral | Case can be marked awaiting funds; it cannot be marked reimbursed for a partial amount |

## Money rules

- Charge the **actual confirmed amount** (item cost + helper fee), never the expected-price guess.
- Price approval is **evidence-based**: the helper attaches a shelf/receipt photo (`evidencePhotoUrl` on the item) when proposing a price; the customer approves what they can see. Photos upload straight to Cloudinary with a server-issued signature — our API never proxies bytes.
- Direct payment: Customer scans the helper-uploaded static QR and pays the helper directly. Staff manually verifies helper deposits and full reimbursements; the app does not connect to bank accounts or move funds.
- Helper collateral check: only staff-approved deposits count. The helper needs an approved registration, at least ₹100 verified collateral, and per-order coverage of the request estimate plus the minimum fee. Orders are not aggregated or reserved.
- Customer exposure: actual payment total is capped at ₹50. An overdue case is created when staff reads the reimbursement queue, not by a background scheduler.
- Future gateway support must use the existing `PaymentProvider` seam. Do not enable a gateway until the provider, custody/refund rules, compliance, and operator process are approved and tested.
- Handover OTP = attestation. The code is born at `mark_purchased`, renders in the API **only to the customer**, and the helper entering it correctly means the items physically changed hands. 5 wrong codes lock the endpoint (founder unlocks via `/admin/`).

## The three rules

1. **Server owns the machine.** The app renders state; it never asserts it.
2. **Every transition is a guarded DB update** — rows-affected checked, inside a transaction.
3. **Every change is audited** — `StatusChange` rows record from/to/actor/time.

# Need It — Order State Machine (the contract)

This is the one page both founders build against. The backend enforces it
(`backend/apps/orders/`), the app renders it. Nothing here changes without
everyone agreeing.

## Order states

`open → accepted → purchased → handed_over → completed`

`cancelled` is a separate end state, reachable per the table below.

## Transitions

| From | To | Trigger | Guard |
|---|---|---|---|
| open | accepted | Helper accepts | Atomic `UPDATE ... WHERE status='open'` + Helper collateral $\ge$ order total — exactly one helper wins; loser gets 409 |
| accepted | open | Helper releases, **or** payment-timeout job fires | Only before purchase; helper is cleared, collateral uncommitted |
| accepted | purchased | Helper marks purchased | **Gate: payment must be `held`** (advance received by helper) — helper never fronts cash |
| accepted | cancelled | Customer cancels before purchase | Manual UPI records refund state only; it does not execute or verify an off-platform transfer |
| purchased | handed_over | Helper enters the customer's 4-digit OTP | Single attestation — the customer SHOWS it, the helper ENTERS it |
| purchased | cancelled | Customer cancels **with helper agreement** | Dispute path |
| handed_over | completed | Handover validated | Mechanical — releases payment record and uncommits helper collateral |
| completed / cancelled | — | terminal | No further transitions |

Any transition not in this table is impossible: the service layer rejects it,
and the guarded write means a stale or double action can never corrupt state.

## Payment sub-machine (parallel, gates the order machine)

`none → pending → held → released` · `pending → failed` · `held → refunded`

**Pilot semantics (D12): Helper-directed UPI QR.**
After the customer approves actual prices, the chat shows a helper-directed
UPI intent and QR for the approved item cost plus helper fee:
1. `POST /api/orders/<id>/pay/` creates a `pending` payment record. It does
   not send money or confirm that the customer paid.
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
   reverse a direct UPI transfer. No customer-remedy or collateral-forfeiture
   process is implemented. Do not use real money until the owner defines and
   verifies that process.
7. Zero commission in pilot (`PLATFORM_CUT_PER_ORDER=0`).

| Payment event | Effect on order |
|---|---|
| `held` (both sides attest; UPI transfer is off-platform) | Unlocks `accepted → purchased`; not proof of transfer or platform custody |
| `failed` | Order stays `accepted`; customer retries |
| Timeout (no payment after price approval) | Order auto-releases to `open`, helper cleared, collateral uncommitted |
| OTP confirmed | Payment record changes to `released` → order `completed`; no funds move through Need It |
| Cancel after direct transfer | Application record may say `refunded`; no transfer or automated reimbursement occurs |
| Ghosting / flake after advance payment | No implemented remedy; live-money use remains blocked |

## Money rules

- Charge the **actual confirmed amount** (item cost + helper fee), never the expected-price guess.
- Price approval is **evidence-based**: the helper attaches a shelf/receipt photo (`evidencePhotoUrl` on the item) when proposing a price; the customer approves what they can see. Photos upload straight to Cloudinary with a server-issued signature — our API never proxies bytes.
- Direct advance payment: Customer pays helper directly via universal `upi://pay` deep link or dynamic QR. Helper must verify receipt in their UPI account before buying.
- Helper collateral check: the API compares an application value (default ₹200, staff-adjustable) with active order estimates. It does not verify custody or implement forfeiture/reimbursement.
- Future gateway support must use the existing `PaymentProvider` seam. Do not enable a gateway until the provider, custody/refund rules, compliance, and operator process are approved and tested.
- Handover OTP = attestation. The code is born at `mark_purchased`, renders in the API **only to the customer**, and the helper entering it correctly means the items physically changed hands. 5 wrong codes lock the endpoint (founder unlocks via `/admin/`).

## The three rules

1. **Server owns the machine.** The app renders state; it never asserts it.
2. **Every transition is a guarded DB update** — rows-affected checked, inside a transaction.
3. **Every change is audited** — `StatusChange` rows record from/to/actor/time.

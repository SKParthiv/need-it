# Need It — Order State Machine (the contract)

This page records current backend states and the confirmed product-flow gaps.
The product target is in `userflow-v2.md` and D15 in `decisions.md`; do not
read current state transitions as proof that the target flow is implemented.

## Current order states

`open → accepted → purchased → handed_over → completed`

`cancelled` is a separate end state, reachable per the table below.

## Transitions

| From | To | Trigger | Guard |
|---|---|---|---|
| open | accepted | Helper accepts | Atomic `UPDATE ... WHERE status='open'`; current guard compares a staff-maintained collateral balance minus other active expected totals with `expected_total`. Equality passes today. Product target requires eligible pre-acceptance chat/amount agreement and request amount strictly below registered collateral. |
| accepted | open | Helper releases, **or** payment-timeout job fires | Only before purchase; helper is cleared, collateral uncommitted |
| accepted | purchased | Helper marks purchased | Current API gate: payment must be `held`. Manual mode records attestations; this is not proof of provider-verified payment or the D15 target sequence. |
| accepted | cancelled | Customer cancels before purchase | Manual UPI records refund state only; it does not execute or verify an off-platform transfer |
| purchased | handed_over | Helper enters the customer's 4-digit OTP | Single attestation — the customer SHOWS it, the helper ENTERS it |
| purchased | cancelled | Customer cancels **with helper agreement** | Dispute path |
| handed_over | completed | Handover validated | Mechanical — releases payment record and uncommits helper collateral |
| completed / cancelled | — | terminal | No further transitions |

Any transition not in this table is impossible: the service layer rejects it,
and the guarded write means a stale or double action can never corrupt state.

## Current payment sub-machine (parallel, gates the order machine)

`none → pending → held → released` · `pending → failed` · `held → refunded`

Current implementation creates one payment record for item cost plus helper
fee after price approval. With the `manual` provider, the customer and helper
confirm separately and `held` records those attestations; it does not verify
or custody the QR/UPI transfer. A provider-settled mode uses its provider's
confirmation path. The current API gates `accepted → purchased` on `held`.

The confirmed product target differs: the helper posts purchase proof first;
the customer pays the goods cost after that proof; helper commission is a
separate payment proposed by the customer (helper visibility remains
undecided); the customer pays the commission; then the helper attests receipt
and the OTP becomes available. Current order/payment states do not model these
as separate events. Do not describe the target as implemented.

| Payment event | Effect on order |
|---|---|
| `held` (manual mode: both sides attest; provider mode: provider-specific confirmation) | Current API unlocks `accepted → purchased`; not the target product ordering |
| `failed` | Order stays `accepted`; customer retries |
| Timeout (no payment after price approval) | Order auto-releases to `open`, helper cleared, collateral released |
| OTP confirmed | Current API records release and completes the order; whether funds move depends on provider mode |
| Ghosting / flake after payment | No automatic customer reimbursement path; owner-defined remedy required |

## Money rules

- Current API charges the actual item cost plus helper fee as one payment, never the expected-price guess. The target separates goods payment from helper commission.
- Price approval is **evidence-based**: the helper attaches a shelf/receipt photo (`evidencePhotoUrl` on the item) when proposing a price; the customer approves what they can see. Photos upload straight to Cloudinary with a server-issued signature — our API never proxies bytes.
- Target goods payment: customer pays after helper posts purchase proof. Provider-managed settlement is unconfirmed and depends on provider/account/use-case approval; otherwise direct QR/UPI is non-escrow and cannot be provider-verified by the app.
- Target commission: customer proposes the helper's commission; helper visibility in a structured UI is undecided. Customer pays it separately, helper attests receipt, then OTP becomes available. No separate commission state or endpoint exists today.
- Target collateral: platform holds helper collateral at registration; acceptance requires request amount strictly below that balance. This is not implemented. Funding, custody, segregation, verification, reconciliation, release, forfeiture, remedies, and multi-order reservation rules are open gates.
- Current OTP behavior: code is created at `mark_purchased` and rendered only to the customer. This precedes the target commission-receipt gate and must not be presented as matching it. 5 wrong codes lock the endpoint (founder unlocks via `/admin/`).

## The three rules

1. **Server owns the machine.** The app renders state; it never asserts it.
2. **Every transition is a guarded DB update** — rows-affected checked, inside a transaction.
3. **Every change is audited** — `StatusChange` rows record from/to/actor/time.

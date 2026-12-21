# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

## Users

SASTRA students requesting errands and student helpers fulfilling them are equally central. Customers request items from outside campus; helpers source and hand them over. Founder/staff are a secondary operating role for authorized admin work. (Source: `docs/userflow-v2.md`, §1.)

## Product Purpose

Help students obtain items from outside campus by connecting requests to student helpers. Evaluate pilot success through completed orders, completion and failure rates, helper response time, trust incidents, support burden, latency, and error rate. Numeric targets remain undecided.

## Positioning

Campus-specific, student-to-student errand coordination combines tag-based helper recommendations, negotiation in an eligible customer-helper chat, purchase proof, and OTP handover. Tags rank recommendations; they do not gate chat or acceptance. The confirmed product direction separates customer payment for purchased goods from the helper's negotiated commission. A provider-managed route for goods payments remains unconfirmed; QR/direct payment is an off-platform fallback, not escrow. (`docs/userflow-v2.md`, §§3–4; `docs/decisions.md`, D15.)

## Operating Context

Customers request items from outside campus. Tags recommend helpers, and an eligible helper can chat with the customer before accepting; that thread continues through the order. The helper posts purchase proof before the customer pays for the goods. The customer proposes helper commission; the helper's visibility of that proposal remains undecided. The customer pays the commission, the helper attests receipt, then the OTP becomes available for handover. Android native is the planned primary pilot client; web remains a companion surface, and iOS is deferred. These are product requirements, not claims about current API support. (`docs/userflow-v2.md`, §§3–5, 9; `docs/decisions.md`, D15.)

## Capabilities and Constraints

- Backend owns authentication and order/payment states; clients render server state and submit intent. Sign-in is through SASTRA Google Workspace, and each account has one role. (`docs/userflow-v2.md`, §§1–3; `docs/state-machine.md`.)
- Platform-held helper collateral at registration is confirmed product intent, but funding, custody, reconciliation, release, forfeiture, and remedies are unresolved. Do not implement or use it live until a viable legal and operational design is approved. The current staff-maintained balance is not proof of custody. (`docs/decisions.md`, D12 and D15.)
- No payment provider or new service is selected. Provider-managed goods settlement is conditional on verified provider/account/use-case eligibility; helper QR/direct payment is non-escrow and cannot be called provider-verified without trusted status. Helper commission is distinct from a platform fee. (`docs/decisions.md`, D15.)
- Keep pilot scope free of shops, COD, AI runtime execution, and client-side authorization. Do not promise gateway settlement, commission automation, collateral custody, or refunds. (`docs/userflow-v2.md`, §8; `docs/decisions.md`, D12–D15.)
- Live-money pilot remains blocked until hosting and data recovery, collateral custody, provider eligibility, and customer-remedy operations are verified. No new paid services without a separate decision. (`docs/deployment-lifecycle.md`, “Scope and remaining gate”; `docs/decisions.md`, D11–D15.)
- Numeric success thresholds, manual-remedy operation, and verified hosting/recovery remain open decisions.

## Brand Commitments

Name: Need It.

## Evidence on Hand

Current product and operating evidence is documented in `docs/userflow-v2.md`, `docs/state-machine.md`, `docs/decisions.md`, and `docs/deployment-lifecycle.md`. No verified testimonials, pilot metrics, load-test results, or evidence that the manual remedy process has been verified are available; do not imply otherwise.

## Product Principles

- Keep customers and helpers equally central to the pilot.
- Keep order and payment truth on the backend; clients express intent and render authoritative state.
- Make purchase proof, negotiated amounts, and handover legible without overstating off-platform payment protection or treating an attestation as provider verification.
- Keep the pilot focused; new paid services and deferred capabilities need a separate decision.
- Treat operational readiness and measured pilot outcomes as prerequisites for claims about scale or live-money safety.

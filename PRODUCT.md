# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

## Users

SASTRA students requesting errands and student helpers fulfilling them are equally central. Customers request items from outside campus; helpers source and hand them over. Founder/staff are a secondary operating role for authorized admin work. (Source: `docs/userflow-v2.md`, §1.)

## Product Purpose

Help students obtain items from outside campus by connecting requests to student helpers. Evaluate pilot success through completed orders, completion and failure rates, helper response time, trust incidents, support burden, latency, and error rate. Numeric targets remain undecided.

## Positioning

Campus-specific, student-to-student errand coordination combines visible price evidence, in-chat coordination, and OTP handover. Customers transfer UPI payments directly to helpers; Need It does not hold or independently verify those funds. (`docs/userflow-v2.md`, §§3–4; `docs/state-machine.md`, “Payment sub-machine”.)

## Operating Context

Customers request items from outside campus; helpers accept, share shelf or receipt evidence for proposed prices, coordinate in per-order chat, shop after direct advance payment, and complete handover with a customer-shown OTP. Android native is the planned primary pilot client; web remains a companion surface, and iOS is deferred. (`docs/userflow-v2.md`, §§3–5, 9; platform choices confirmed by the user.)

## Capabilities and Constraints

- Backend owns authentication and order/payment states; clients render server state and submit intent. Sign-in is through SASTRA Google Workspace, and each account has one role. (`docs/userflow-v2.md`, §§1–3; `docs/state-machine.md`.)
- Keep pilot scope free of payment-gateway or commission UI, shops, COD, AI runtime execution, and client-side authorization. (`docs/userflow-v2.md`, §8; `docs/decisions.md`, D12–D14.)
- Helper collateral is staff-maintained data, not verified custody. The system does not implement collateral forfeiture, customer reimbursement, or an automatic refund guarantee. (`docs/userflow-v2.md`, §§3, 7; `docs/decisions.md`, D12.)
- Live-money pilot remains blocked until hosting and data recovery, plus the manual customer-remedy process, are verified. No new paid services without a separate decision. (`docs/deployment-lifecycle.md`, “Scope and remaining gate”; `docs/decisions.md`, D11–D12.)
- Numeric success thresholds, manual-remedy operation, and verified hosting/recovery remain open decisions.

## Brand Commitments

Name: Need It.

## Evidence on Hand

Current product and operating evidence is documented in `docs/userflow-v2.md`, `docs/state-machine.md`, `docs/decisions.md`, and `docs/deployment-lifecycle.md`. No verified testimonials, pilot metrics, load-test results, or evidence that the manual remedy process has been verified are available; do not imply otherwise.

## Product Principles

- Keep customers and helpers equally central to the pilot.
- Keep order and payment truth on the backend; clients express intent and render authoritative state.
- Make prices and handover legible through evidence and OTP, without overstating off-platform payment protection.
- Keep the pilot focused; new paid services and deferred capabilities need a separate decision.
- Treat operational readiness and measured pilot outcomes as prerequisites for claims about scale or live-money safety.

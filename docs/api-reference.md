# API Reference

Base URL: `/api/`. Auth: `Authorization: Token <key>` on every endpoint
except register/login/verify. JSON in, JSON out. Errors are
`{"detail": "..."}` with a 4xx status.

`GET /api/health/` is unauthenticated and returns `status`, deployed `version`,
database status, and a timestamp. Every response includes an `X-Request-ID`
header; include it when reporting a production failure.

Status vocabulary (exact strings, shared with the clients):
`open → deadline_proposed → accepted → purchased → handed_over → completed`,
plus `cancelled`.
Payment: `none → pending → held → released`, plus `failed`, `refunded`.

## Auth & profile

| Method | Path | Who | Body → Response |
| --- | --- | --- | --- |
| POST | `auth/google/` | anyone | **Primary sign-in.** `{id_token, role?}` → `{token, user}`. Verifies the Google token server-side (signature + audience + `email_verified` + Workspace `hd` ∈ `COLLEGE_EMAIL_DOMAINS`); account is born `is_verified_student:true`. `role` required on first sign-in; choosing helper promotes an existing customer, and helper accounts never downgrade. 503 when `GOOGLE_CLIENT_ID` unset |
| POST/GET | legacy `auth/register/`, `auth/login/`, `auth/resend-verification/`, `auth/verify-email/`, `auth/verify/` | anyone | **Retired.** Return 410; no email/password or email-link authentication is supported |
| POST | `auth/logout/` | authed | — → 204, token destroyed |
| GET | `me/` | authed | — → `{user}` incl. trust summary (`problems`, `blocked`) |

Google's signed hosted-domain claim must match `COLLEGE_EMAIL_DOMAINS`
(`sastra.ac.in` in production).

## Orders

| Method | Path | Who | Effect |
| --- | --- | --- | --- |
| GET | `feed/` | approved helper with ≥₹100 verified collateral | open orders; also releases accepted orders idle >30 min without pending/held payment |
| GET | `requests/?scope=customer` | authed | requests created by the caller; helpers may use customer actions |
| GET | `requests/?scope=helper` | helper | requests assigned to the caller |
| POST | `requests/create/` | verified customer or helper | `{neededBy, pickupPoint, expectedTotal, isUrgent?, items:[{name, quantity, expectedPrice, notes?, alternativesAllowed?}]}` → `{request}`; prohibited campus-item terms rejected in names and notes |
| GET | `requests/<id>/` | participant | order detail with items + history |
| POST | `requests/<id>/accept/` | helper | atomic lock; 409 if taken |
| POST | `requests/<id>/items/<item_id>/propose-price/` | helper | `{actualPrice, evidencePhotoUrl?}` — photo must be a `res.cloudinary.com/<our-cloud>` URL (proof it went through our signed upload) |
| POST | `requests/<id>/approve-price/` | customer | approves all proposed prices |
| POST | `requests/<id>/items/<item_id>/unavailable/` | helper | marks item unavailable (excluded from charge) |
| POST | `requests/<id>/items/<item_id>/replacement/` | assigned helper | Replacement name and reason; prohibited campus-item terms are rejected |
| POST | `requests/<id>/items/<item_id>/approve-replacement/` | customer | accepts replacement |
| GET | `uploads/signature/` | any verified | one signed direct→Cloudinary upload params (`cloudName`, `apiKey`, `timestamp`, `folder`, `signature`); **503 when unconfigured** |
| POST | `requests/<id>/mark-purchased/` | helper | **gated: payment must be `held` + all prices approved** |
| POST | `requests/<id>/confirm-handover/` | helper | `{code}` — the customer's 4-digit OTP; correct → `completed` + payment `released` + payout created. Wrong codes counted, locks after 5 |
| POST | `requests/<id>/cancel/` | participant | updates order/payment records; direct UPI transfer is not reversed or refunded automatically; post-purchase needs helper agreement |
| POST | `requests/<id>/release/` | — | legacy manual release; the handover path releases automatically |

## Payments (D15: helper-uploaded UPI QR)

The customer sends the approved item cost plus helper fee directly to the
helper. Total payment is capped at ₹50. `held`, `released`, and `refunded`
are application records in manual mode. Need It does not verify, hold,
transfer, or automatically refund UPI money. Staff manually reviews overdue
cases and records full reimbursements; the app does not connect to bank
accounts or initiate transfers. Startup rejects any provider other than
`manual`; Razorpay credentials do not enable gateway checkout.

| Method | Path | Who | Body → Response |
| --- | --- | --- | --- |
| GET | `orders/<id>/payment-status/` | participant | — → `{status, item_cost?, helper_fee?, total?, provider, can_pay, helper_qr_available, maximum_total, customer_confirmed, helper_confirmed}`; `helper_qr_url` is returned when an active manual payment exists |
| POST | `orders/<id>/pay/` | customer | `{helperFee}` (₹20–50) → `{status:"pending", total, provider, paymentUrl?, helperQrUrl?}`. Requires approved helper, verified collateral, approved prices, a future deadline, and total ≤₹50. Creates a record only; it does not transfer money or attest payment. Idempotent |
| POST | `orders/<id>/confirm-payment/` | customer or assigned helper | Records that caller's attestation. Manual mode becomes `held` only after both customer and helper attest; this does not verify or hold funds |
| GET | `orders/<id>/helper-qr/` | order participant | Returns the helper's private QR image only while an eligible manual payment is pending/held |

## Helper Enrollment, Collateral & Mobile Admin (D15, D13)

| Method | Path | Who | Body / Effect |
| --- | --- | --- | --- |
| GET | `helper-registration/` | helper | Enrollment state, verified collateral, QR state, and latest deposit |
| POST | `helper-registration/` | verified customer or helper | Promotes customer to helper capability and starts enrollment; cannot downgrade |
| POST | `helper-qr/` | helper | Multipart `image` (PNG/JPEG/WebP, max 2 MiB); uploads or replaces the customer-payment QR |
| GET | `collateral/` | authenticated | Verified collateral balance and helper enrollment state; legacy application balances do not count |
| GET | `collateral-deposit-qr/` | helper | Returns the staff-configured collateral deposit QR image |
| GET/POST | `collateral-deposits/` | verified helper | List own deposits / submit `{amount, transferReference}`; amount must be at least ₹100; submission does not credit collateral |
| GET/PUT | `admin/collateral-deposit-qr/` | staff | Read configuration / set multipart `image`; changing QR is blocked while deposits are pending |
| GET | `admin/collateral-deposits/?status=pending` | staff | Deposit review queue (`status=all` includes prior decisions) |
| POST | `admin/collateral-deposits/<id>/decision/` | staff | `{decision:"approve"|"decline", note}`; explanation required; only approval credits verified collateral |
| GET | `admin/reimbursements/?status=open` | staff | Lazily creates cases for overdue accepted/purchased orders with pending/held payments; no background scheduler |
| POST | `admin/reimbursements/<id>/decision/` | staff | `{decision:"reimburse"|"awaiting_funds"|"dismiss", note, refundReference?}`; full amount only; reimbursement requires sufficient collateral and a transfer reference |
| POST | `admin/collateral/<user_id>/` | staff | Retired; returns 410. Use deposit submission and review instead |
| GET | `admin/overview/` | staff only | Metrics for `/app/admin` mobile dashboard: live orders, pending reports, active helpers |

Helpers are checked per order; collateral is not reserved or aggregated
across overlapping orders. If reimbursement reduces verified collateral
below ₹100, new order acceptance/payment is frozen until an approved top-up.

## Delivery deadlines

| Method | Path | Who | Body / Effect |
| --- | --- | --- | --- |
| POST | `requests/<id>/propose-deadline/` | assigned helper | `{neededBy}` — proposes a different future deadline; cannot change after payment starts |
| POST | `requests/<id>/respond-deadline/` | customer | `{approve:boolean}` — approve activates the proposal; decline clears the helper and returns the request to the feed |

## Dataset & Analytics (D14)

| Command / Tool | Environment | Effect |
| --- | --- | --- |
| `python manage.py export_errand_dataset` | Backend CLI | Dumps privacy-scrubbed, de-identified errand logs (`.parquet` / `.csv`) for Kaggle/AI dataset pipeline per `docs/ai-roadmap.md` |

## Chat

| Method | Path | Who | Body |
| --- | --- | --- | --- |
| GET/POST | `orders/<id>/messages/` | participant | GET list / POST `{text, photoUrl?}` |

## Notifications

| Method | Path | Effect |
| --- | --- | --- |
| GET | `notifications/` | my notifications (types: accepted, item_unavailable, price_change, ready_for_pickup, completed, broadcast) |
| POST | `notifications/<id>/read/` | mark one read |
| POST | `notifications/read-all/` | mark all read |

## Availability (helpers)

| Method | Path | Body |
| --- | --- | --- |
| GET | `availability/` | my windows |
| POST | `availability/add/` | `{date:"YYYY-MM-DD", timeWindow:"6:30 PM–8:30 PM"}` |
| DELETE | `availability/<id>/` | owner only |

## Reports

| Method | Path | Who | Body |
| --- | --- | --- | --- |
| POST | `reports/file/` | order participant | `{orderId, reason, details?}` |
| GET | `reports/` | authed | my filed reports |

Resolution is manual by founders via `/app/admin` or Django `/admin/`; the blame actions
(resolve against customer/helper) feed the trust problem counts below.

## Trust

| Method | Path | Who | Body |
| --- | --- | --- | --- |
| POST | `orders/<id>/rate/` | order participant, after `completed` | `{stars 1-5, note?}` → 201; one per side per order (409 on repeat) |

Problem counts block automatically: helpers at the threshold can't accept,
customers can't post (403 with reason). Sources: admin-confirmed reports
(blame actions on the Reports admin page) + flakes (helper cancels after
accepting, or lets an accepted order go stale). Thresholds live in
`/admin/` → Trust policy — tune them live during the pilot.

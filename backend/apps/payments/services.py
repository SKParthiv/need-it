import logging

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from .models import Payment, PaymentStatus, Payout, PayoutStatus
from .providers import get_provider, provider_by_name

logger = logging.getLogger(__name__)


class CollateralDecisionError(ValueError):
    pass


def decide_collateral_deposit(deposit_id, staff_user, decision, note):
    from apps.users.models import User
    from .models import CollateralDeposit, CollateralDepositStatus

    with transaction.atomic():
        deposit = (CollateralDeposit.objects.select_for_update()
                   .select_related("helper").filter(pk=deposit_id).first())
        if not deposit:
            raise CollateralDecisionError("Deposit not found.")
        if deposit.status != CollateralDepositStatus.PENDING:
            raise CollateralDecisionError("This deposit has already been reviewed.")
        helper = User.objects.select_for_update().get(pk=deposit.helper_id)
        if decision == "approve":
            helper.verified_collateral_balance += deposit.amount
            helper.helper_registration_status = User.HelperRegistrationStatus.APPROVED
            helper.helper_registration_message = note
            helper.save(update_fields=(
                "verified_collateral_balance",
                "helper_registration_status",
                "helper_registration_message",
            ))
            deposit.status = CollateralDepositStatus.APPROVED
        elif decision == "decline":
            if deposit.kind == "top_up" and helper.verified_collateral_balance >= 100:
                helper.helper_registration_status = User.HelperRegistrationStatus.APPROVED
            elif deposit.kind == "top_up":
                helper.helper_registration_status = User.HelperRegistrationStatus.NEEDS_TOP_UP
            else:
                helper.helper_registration_status = User.HelperRegistrationStatus.DECLINED
            helper.helper_registration_message = note
            helper.save(update_fields=(
                "helper_registration_status",
                "helper_registration_message",
            ))
            deposit.status = CollateralDepositStatus.DECLINED
        else:
            raise CollateralDecisionError("Decision must be approve or decline.")
        deposit.decision_note = note
        deposit.decided_by = staff_user
        deposit.decided_at = timezone.now()
        deposit.save(update_fields=(
            "status", "decision_note", "decided_by", "decided_at",
        ))
        logger.info(
            "collateral deposit reviewed deposit_id=%s helper_id=%s decision=%s staff_id=%s",
            deposit.pk, helper.pk, decision, staff_user.pk,
        )
        return deposit


def flag_overdue_reimbursements(now=None):
    from apps.orders.models import OrderStatus, Request
    from .models import ReimbursementCase

    now = now or timezone.now()
    overdue = (Request.objects.filter(
        needed_by__lte=now,
        status__in=(OrderStatus.ACCEPTED, OrderStatus.PURCHASED),
        helper__isnull=False,
        payment__status__in=(PaymentStatus.PENDING, PaymentStatus.HELD),
    ).select_related("payment"))
    created = 0
    for order in overdue:
        with transaction.atomic():
            locked_order = Request.objects.select_for_update().filter(pk=order.pk).first()
            if (not locked_order
                    or locked_order.status not in (OrderStatus.ACCEPTED, OrderStatus.PURCHASED)
                    or locked_order.needed_by > now
                    or not locked_order.helper_id):
                continue
            payment = Payment.objects.select_for_update().filter(
                request_id=locked_order.pk,
                status__in=(PaymentStatus.PENDING, PaymentStatus.HELD),
            ).first()
            if not payment:
                continue
            _, was_created = ReimbursementCase.objects.get_or_create(
                request=locked_order,
                defaults={
                    "payment": payment,
                    "helper_id": locked_order.helper_id,
                    "amount": payment.total,
                },
            )
            created += int(was_created)
    return created


def decide_reimbursement(case_id, staff_user, decision, note, refund_reference=""):
    from apps.users.models import User
    from .models import ReimbursementCase, ReimbursementStatus

    with transaction.atomic():
        case = (ReimbursementCase.objects.select_for_update()
                .select_related("helper").filter(pk=case_id).first())
        if not case:
            raise CollateralDecisionError("Reimbursement case not found.")
        if case.status in (ReimbursementStatus.REIMBURSED, ReimbursementStatus.DISMISSED):
            raise CollateralDecisionError("This reimbursement case is already closed.")
        helper = User.objects.select_for_update().get(pk=case.helper_id)
        if decision == "awaiting_funds":
            case.status = ReimbursementStatus.AWAITING_FUNDS
        elif decision == "dismiss":
            case.status = ReimbursementStatus.DISMISSED
        elif decision == "reimburse":
            refund_reference = (refund_reference or "").strip()
            if not refund_reference or len(refund_reference) > 80:
                raise CollateralDecisionError("A refund transfer reference is required.")
            if helper.verified_collateral_balance < case.amount:
                raise CollateralDecisionError(
                    "Verified collateral does not cover the full reimbursement amount."
                )
            helper.verified_collateral_balance -= case.amount
            if helper.verified_collateral_balance < 100:
                helper.helper_registration_status = User.HelperRegistrationStatus.NEEDS_TOP_UP
                helper.helper_registration_message = (
                    "Collateral is below ₹100 after reimbursement. Submit a top-up before accepting new orders."
                )
            helper.save(update_fields=(
                "verified_collateral_balance",
                "helper_registration_status",
                "helper_registration_message",
            ))
            case.status = ReimbursementStatus.REIMBURSED
            case.refund_reference = refund_reference
        else:
            raise CollateralDecisionError("Decision must be reimburse, awaiting_funds, or dismiss.")
        case.decision_note = note
        case.decided_by = staff_user
        case.decided_at = timezone.now()
        case.save(update_fields=(
            "status", "decision_note", "refund_reference", "decided_by", "decided_at",
        ))
        logger.info(
            "reimbursement reviewed case_id=%s order_id=%s helper_id=%s decision=%s staff_id=%s",
            case.pk, case.request_id, helper.pk, decision, staff_user.pk,
        )
        return case


def create_payment(request, item_cost, helper_fee, idempotency_key):
    """Charge the ACTUAL confirmed amount (cost + fee), never the expected guess.

    Idempotent: re-calling while a payment is PENDING or HELD returns it
    unchanged — a double-tap must never regress status or double-charge.
    After a refund/failure the amounts are re-quoted and charged again.
    Returns the Payment object (callers need .status and .total).
    """
    payment, _ = Payment.objects.get_or_create(
        request=request,
        defaults={"item_cost": item_cost, "helper_fee": helper_fee,
                  "idempotency_key": idempotency_key},
    )
    if payment.status in (PaymentStatus.PENDING, PaymentStatus.HELD):
        return payment
    if payment.item_cost != item_cost or payment.helper_fee != helper_fee:
        payment.item_cost = item_cost
        payment.helper_fee = helper_fee
        payment.save(update_fields=("item_cost", "helper_fee", "updated_at"))
    provider = get_provider()
    provider.create_charge(payment)
    return payment


def release_to_helper(payment):
    """Called after BOTH handover codes confirmed. Idempotent via provider."""
    if payment.status != PaymentStatus.HELD:
        return payment  # already released/refunded — safe no-op
    return get_provider().release(payment)


def refund(payment):
    if payment.status in (PaymentStatus.HELD, PaymentStatus.PENDING):
        return get_provider().refund(payment)
    return payment


def confirm_payment(payment, user):
    if user.id == payment.request.customer_id:
        payment.customer_confirmed = True
    elif user.id == payment.request.helper_id:
        payment.helper_confirmed = True
    else:
        raise ValueError("Only the customer or assigned helper can confirm payment.")
    payment.save(update_fields=("customer_confirmed", "helper_confirmed", "updated_at"))
    if payment.customer_confirmed and payment.helper_confirmed:
        get_provider().confirm(payment)
    return payment


# --- Merchant-of-record payouts -------------------------------------------------

class PayoutError(Exception):
    pass


class PayoutNotFound(PayoutError):
    pass


class PayoutConflict(PayoutError):
    """Already settled — a retry, not a new state."""


def create_payout_for_order(order):
    """Create the helper payout when an order completes AND the platform holds
    the money (merchant of record). One per order via the OneToOne — safe to
    call again after a crash. Manual-mode orders create nothing: that money
    moved customer→helper directly."""
    try:
        payment = order.payment
    except Payment.DoesNotExist:
        return None
    if not provider_by_name(payment.provider).settles_via_platform:
        return None
    # The cut can never exceed the fee — the helper always keeps the item cost.
    cut = min(settings.PLATFORM_CUT_PER_ORDER, payment.helper_fee)
    payout, created = Payout.objects.get_or_create(
        request=order,
        defaults={
            "helper_id": order.helper_id,
            "item_cost": payment.item_cost,
            "helper_fee": payment.helper_fee,
            "platform_cut": cut,
            "amount": payment.item_cost + payment.helper_fee - cut,
            "upi_id": getattr(order.helper, "upi_id", "") if order.helper else "",
        },
    )
    if created:
        logger.info(
            "payout created payout_id=%s order_id=%s helper_id=%s amount=%s cut=%s",
            payout.pk, order.pk, order.helper_id, payout.amount, cut,
        )
    return payout


def mark_paid(payout_id, staff_user, utr):
    """Guarded settle: only a DUE row can become PAID (rows-affected check), so
    a double-click or two founders settling at once can never double-record."""
    utr = (utr or "").strip()
    if not utr or len(utr) > 64:
        raise PayoutError("A UPI transaction reference (UTR) is required.")
    rows = (Payout.objects.filter(pk=payout_id, status=PayoutStatus.DUE)
            .update(status=PayoutStatus.PAID, utr=utr,
                    paid_by=staff_user, paid_at=timezone.now()))
    if rows:
        logger.info("payout settled payout_id=%s by_user=%s utr=%s",
                    payout_id, staff_user.pk, utr)
        return Payout.objects.get(pk=payout_id)
    if not Payout.objects.filter(pk=payout_id).exists():
        raise PayoutNotFound("Payout not found.")
    raise PayoutConflict("Payout is already settled.")

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAdminUser
from django.http import HttpResponse
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.response import Response
from .models import (
    CollateralAccountQr,
    CollateralDeposit,
    CollateralDepositStatus,
    Payment,
    PaymentStatus,
    Payout,
    PayoutStatus,
    ReimbursementCase,
    ReimbursementStatus,
)
from .providers import get_provider
from .services import (confirm_payment, create_payment, mark_paid,
                       PayoutError, PayoutNotFound, PayoutConflict,
                       CollateralDecisionError, decide_collateral_deposit,
                       flag_overdue_reimbursements, decide_reimbursement)
from apps.orders.models import OrderStatus, Request, RequestItem
from django.conf import settings


@api_view(["GET"])
def payment_status(request, order_id):
    order = Request.objects.filter(pk=order_id).filter(
        customer=request.user
    ).first()
    if not order:
        order = Request.objects.filter(pk=order_id, helper=request.user).first()
    if not order:
        return Response({"detail": "Order not found."}, status=404)
    p = Payment.objects.filter(request=order).first()
    helper = order.helper
    if not p:
        unavailable = RequestItem.ItemStatus.UNAVAILABLE
        prices_ready = not order.items.exclude(status=unavailable).filter(
            price_approved=False,
        ).exists()
        item_cost = sum(
            (item.actual_price or 0) * item.quantity
            for item in order.items.exclude(status=unavailable)
        )
        total_minimum = item_cost + settings.HELPER_FEE_MIN
        eligible = bool(
            order.status == OrderStatus.ACCEPTED
            and helper
            and helper.helper_registration_status == "approved"
            and helper.verified_collateral_balance >= 100
            and total_minimum <= 50
            and total_minimum <= helper.verified_collateral_balance
            and helper.helper_upi_qr_image
            and order.needed_by > timezone.now()
            and prices_ready
        )
        return Response({
            "status": "none",
            "provider": get_provider().name,
            "can_pay": eligible,
            "helper_qr_available": bool(helper and helper.helper_upi_qr_image),
            "customer_confirmed": False,
            "helper_confirmed": False,
            "maximum_total": 50,
        })
    res = {"status": p.status, "item_cost": p.item_cost,
           "helper_fee": p.helper_fee, "total": p.total,
           "provider": p.provider or get_provider().name,
           "payment_url": p.payment_url or None,
           "can_pay": bool(
               p.status in (PaymentStatus.PENDING, PaymentStatus.HELD)
               and p.provider == "manual"
               and helper
               and helper.helper_registration_status == "approved"
               and helper.verified_collateral_balance >= 100
               and helper.verified_collateral_balance >= p.total
               and p.total <= 50
               and helper.helper_upi_qr_image
           ),
           "helper_qr_available": bool(helper and helper.helper_upi_qr_image),
           "customer_confirmed": p.customer_confirmed,
           "helper_confirmed": p.helper_confirmed}
    if res["can_pay"]:
        res["helper_qr_url"] = f"/api/orders/{order.pk}/helper-qr/"
    return Response(res)


@api_view(["POST"])
def pay(request, order_id):
    from apps.users.models import User

    with transaction.atomic():
        order = Request.objects.select_for_update().filter(
            pk=order_id,
            customer=request.user,
        ).first()
        if not order:
            return Response({"detail": "Order not found."}, status=404)
        if order.status != OrderStatus.ACCEPTED:
            return Response(
                {"detail": "Payment can start only after a helper accepts the order."},
                status=400,
            )
        if order.needed_by <= timezone.now():
            return Response({"detail": "The delivery deadline has passed."}, status=400)
        helper = User.objects.select_for_update().filter(pk=order.helper_id).first()
        if (not helper
                or helper.helper_registration_status != User.HelperRegistrationStatus.APPROVED
                or helper.verified_collateral_balance < 100):
            return Response(
                {"detail": "The helper does not have approved collateral available for new payments."},
                status=409,
            )
        provider = get_provider()
        if provider.name == "manual" and not helper.helper_upi_qr_image:
            return Response({"detail": "The helper has not uploaded a payment QR."}, status=409)
        unavailable = RequestItem.ItemStatus.UNAVAILABLE
        if RequestItem.objects.filter(request=order).exclude(
            status=unavailable
        ).filter(price_approved=False).exists():
            return Response({"detail": "All item prices must be approved first."}, status=400)
        item_cost = sum(
            (item.actual_price or 0) * item.quantity
            for item in order.items.exclude(status=unavailable)
        )
        raw_helper_fee = request.data.get("helperFee", settings.HELPER_FEE_MIN)
        try:
            helper_fee = int(raw_helper_fee)
        except (TypeError, ValueError):
            return Response({"detail": "helperFee must be an integer."}, status=400)
        if not settings.HELPER_FEE_MIN <= helper_fee <= settings.HELPER_FEE_MAX:
            return Response({
                "detail": (
                    f"helperFee must be between {settings.HELPER_FEE_MIN} "
                    f"and {settings.HELPER_FEE_MAX}."
                )
            }, status=400)
        total = item_cost + helper_fee
        if total > 50:
            return Response(
                {"detail": "The demo payment limit is ₹50 total, including the helper fee."},
                status=400,
            )
        if total > helper.verified_collateral_balance:
            return Response(
                {"detail": "The full payment exceeds the helper's verified collateral."},
                status=409,
            )
        try:
            payment = create_payment(order, item_cost, helper_fee, str(order.id))
        except RuntimeError:
            return Response(
                {"detail": "Online payment is not configured yet. Try again later."},
                status=503,
            )
        resp = {
            "status": payment.status,
            "total": payment.total,
            "paymentUrl": payment.payment_url or None,
            "provider": payment.provider,
            "customer_confirmed": payment.customer_confirmed,
            "helper_confirmed": payment.helper_confirmed,
        }
        if provider.name == "manual":
            resp["helperQrUrl"] = f"/api/orders/{order.pk}/helper-qr/"
    return Response(resp, status=201)


@api_view(["POST"])
def confirm(request, order_id):
    payment = Payment.objects.filter(request_id=order_id).select_related("request").first()
    if not payment:
        return Response({"detail": "Payment not found."}, status=404)
    if payment.provider != "manual":
        return Response(
            {"detail": "Gateway payments confirm automatically after capture — no manual confirm."},
            status=400)
    try:
        payment = confirm_payment(payment, request.user)
    except ValueError as error:
        return Response({"detail": str(error)}, status=403)
    return Response({
        "status": payment.status,
        "customer_confirmed": payment.customer_confirmed,
        "helper_confirmed": payment.helper_confirmed,
    })


# --- Payouts (merchant of record) ------------------------------------------------

def _payout_dict(p):
    """camelCase to match the rest of the API. upiId is the helper's LIVE
    profile value — the account money actually goes to — with the creation-time
    snapshot kept alongside for audit."""
    live_upi = getattr(p.helper, "upi_id", "") or p.upi_id
    return {
        "id": p.id,
        "orderId": p.request_id,
        "helper": {
            "id": p.helper_id,
            "name": p.helper.get_full_name() or p.helper.email,
            "email": p.helper.email,
        },
        "upiId": live_upi,
        "upiIdAtCreation": p.upi_id,
        "itemCost": p.item_cost,
        "helperFee": p.helper_fee,
        "platformCut": p.platform_cut,
        "amount": p.amount,
        "status": p.status,
        "utr": p.utr,
        "paidBy": p.paid_by.email if p.paid_by else None,
        "createdAt": p.created_at.isoformat(),
        "paidAt": p.paid_at.isoformat() if p.paid_at else None,
    }


@api_view(["GET"])
@permission_classes([IsAdminUser])
def admin_payouts(request):
    status_filter = request.GET.get("status", PayoutStatus.DUE)
    payouts = Payout.objects.select_related("helper", "paid_by")
    if status_filter != "all":
        payouts = payouts.filter(status=status_filter)
    newest_first = status_filter != PayoutStatus.DUE
    payouts = payouts.order_by("-paid_at" if newest_first else "created_at")
    return Response([_payout_dict(p) for p in payouts])


@api_view(["POST"])
@permission_classes([IsAdminUser])
def admin_mark_payout_paid(request, payout_id):
    try:
        payout = mark_paid(payout_id, request.user, request.data.get("utr", ""))
    except PayoutNotFound as error:
        return Response({"detail": str(error)}, status=404)
    except PayoutConflict as error:
        return Response({"detail": str(error)}, status=409)
    except PayoutError as error:
        return Response({"detail": str(error)}, status=400)
    return Response(_payout_dict(payout))


@api_view(["GET"])
def earnings(request):
    """The logged-in helper's own settlement view: what's due, what's paid."""
    payouts = (Payout.objects.filter(helper=request.user)
               .select_related("helper", "paid_by").order_by("-created_at"))
    due_total = sum(p.amount for p in payouts if p.status == PayoutStatus.DUE)
    paid_total = sum(p.amount for p in payouts if p.status == PayoutStatus.PAID)
    return Response({
        "dueTotal": due_total,
        "paidTotal": paid_total,
        "payouts": [_payout_dict(p) for p in payouts],
    })


def _deposit_dict(deposit):
    helper = deposit.helper
    return {
        "id": deposit.id,
        "helperId": helper.id,
        "helperName": helper.get_full_name() or helper.username,
        "amount": deposit.amount,
        "kind": deposit.kind,
        "transferReference": deposit.transfer_reference,
        "status": deposit.status,
        "decisionNote": deposit.decision_note,
        "submittedAt": deposit.submitted_at.isoformat(),
        "decidedAt": deposit.decided_at.isoformat() if deposit.decided_at else None,
    }


def _reimbursement_dict(case):
    order = case.request
    return {
        "id": case.id,
        "orderId": order.id,
        "helperId": case.helper_id,
        "helperName": case.helper.get_full_name() or case.helper.username,
        "customerName": order.customer.get_full_name() or order.customer.username,
        "amount": case.amount,
        "deadline": order.needed_by.isoformat(),
        "status": case.status,
        "decisionNote": case.decision_note,
        "refundReference": case.refund_reference,
        "createdAt": case.created_at.isoformat(),
        "decidedAt": case.decided_at.isoformat() if case.decided_at else None,
    }


@api_view(["GET"])
def collateral_deposit_qr(request):
    if request.user.role != "helper":
        return Response({"detail": "Helper accounts only."}, status=403)
    qr = CollateralAccountQr.objects.filter(image__isnull=False).first()
    if not qr:
        return Response({"detail": "Deposit QR is not configured."}, status=404)
    response = HttpResponse(bytes(qr.image), content_type=qr.content_type)
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


@api_view(["GET", "PUT"])
@permission_classes([IsAdminUser])
def admin_collateral_deposit_qr(request):
    if request.method == "GET":
        qr = CollateralAccountQr.objects.filter(pk=1).first()
        return Response({"configured": bool(qr and qr.image)})
    if CollateralDeposit.objects.filter(status=CollateralDepositStatus.PENDING).exists():
        return Response(
            {"detail": "Resolve pending deposits before changing the deposit QR."},
            status=409,
        )
    from .qr import read_qr_image
    try:
        image, content_type = read_qr_image(request.FILES.get("image"))
    except ValueError as error:
        return Response({"detail": str(error)}, status=400)
    CollateralAccountQr.objects.update_or_create(
        pk=1,
        defaults={
            "image": image,
            "content_type": content_type,
            "updated_by": request.user,
        },
    )
    return Response({"configured": True})


@api_view(["GET", "POST"])
def collateral_deposits(request):
    if request.user.role != "helper" or not request.user.is_verified_student:
        return Response({"detail": "Verified helper accounts only."}, status=403)
    if request.method == "GET":
        deposits = CollateralDeposit.objects.filter(helper=request.user).order_by("-submitted_at")
        return Response([_deposit_dict(deposit) for deposit in deposits[:50]])

    raw_amount = request.data.get("amount")
    try:
        amount = int(raw_amount)
    except (TypeError, ValueError):
        return Response({"detail": "Deposit amount must be an integer."}, status=400)
    if amount < 100:
        return Response({"detail": "The minimum helper collateral deposit is ₹100."}, status=400)
    reference = str(request.data.get("transferReference", "")).strip()
    if not reference or len(reference) > 80:
        return Response({"detail": "A transfer reference of 1–80 characters is required."}, status=400)
    if not request.user.helper_upi_qr_image:
        return Response({"detail": "Upload your customer payment QR before applying."}, status=400)
    if not CollateralAccountQr.objects.filter(image__isnull=False).exists():
        return Response({"detail": "The helper deposit QR is not configured yet."}, status=503)
    if CollateralDeposit.objects.filter(
        helper=request.user,
        status=CollateralDepositStatus.PENDING,
    ).exists():
        return Response({"detail": "A deposit is already awaiting review."}, status=409)

    from apps.users.models import User
    kind = (
        "top_up"
        if request.user.helper_registration_status in (
            User.HelperRegistrationStatus.APPROVED,
            User.HelperRegistrationStatus.NEEDS_TOP_UP,
        )
        else "registration"
    )
    try:
        with transaction.atomic():
            deposit = CollateralDeposit.objects.create(
                helper=request.user,
                kind=kind,
                amount=amount,
                transfer_reference=reference,
            )
            if kind == "registration":
                User.objects.filter(pk=request.user.pk).update(
                    helper_registration_status=User.HelperRegistrationStatus.PENDING,
                    helper_registration_message="",
                )
    except IntegrityError:
        return Response(
            {"detail": "That transfer reference has already been submitted."},
            status=409,
        )
    return Response(_deposit_dict(deposit), status=201)


@api_view(["GET"])
@permission_classes([IsAdminUser])
def admin_collateral_deposits(request):
    status_filter = request.GET.get("status", "pending")
    deposits = CollateralDeposit.objects.select_related("helper")
    if status_filter != "all":
        deposits = deposits.filter(status=status_filter)
    return Response([_deposit_dict(deposit) for deposit in deposits[:100]])


@api_view(["POST"])
@permission_classes([IsAdminUser])
def admin_decide_collateral_deposit(request, deposit_id):
    decision = str(request.data.get("decision", "")).strip()
    note = str(request.data.get("note", "")).strip()
    if decision not in ("approve", "decline"):
        return Response({"detail": "Decision must be approve or decline."}, status=400)
    if not note or len(note) > 300:
        return Response({"detail": "A review explanation of 1–300 characters is required."}, status=400)
    try:
        deposit = decide_collateral_deposit(deposit_id, request.user, decision, note)
    except CollateralDecisionError as error:
        return Response({"detail": str(error)}, status=409)
    return Response(_deposit_dict(deposit))


@api_view(["GET"])
@permission_classes([IsAdminUser])
def admin_reimbursements(request):
    flag_overdue_reimbursements()
    status_filter = request.GET.get("status", "open")
    cases = ReimbursementCase.objects.select_related(
        "request", "request__customer", "helper",
    )
    if status_filter == "open":
        cases = cases.filter(status__in=(
            ReimbursementStatus.PENDING,
            ReimbursementStatus.AWAITING_FUNDS,
        ))
    elif status_filter != "all":
        cases = cases.filter(status=status_filter)
    return Response([_reimbursement_dict(case) for case in cases[:100]])


@api_view(["POST"])
@permission_classes([IsAdminUser])
def admin_decide_reimbursement(request, case_id):
    decision = str(request.data.get("decision", "")).strip()
    note = str(request.data.get("note", "")).strip()
    reference = str(request.data.get("refundReference", "")).strip()
    if decision not in ("reimburse", "awaiting_funds", "dismiss"):
        return Response(
            {"detail": "Decision must be reimburse, awaiting_funds, or dismiss."},
            status=400,
        )
    if not note or len(note) > 300:
        return Response({"detail": "A review explanation of 1–300 characters is required."}, status=400)
    try:
        case = decide_reimbursement(case_id, request.user, decision, note, reference)
    except CollateralDecisionError as error:
        return Response({"detail": str(error)}, status=409)
    return Response(_reimbursement_dict(case))

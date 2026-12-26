import logging

from django.conf import settings
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAdminUser, IsAuthenticated
from django.http import HttpResponse
from rest_framework.response import Response
from .models import User
from .serializers import UserSerializer

logger = logging.getLogger(__name__)


@api_view(["GET", "PATCH"])
def me(request):
    if request.method == "PATCH":
        # Whitelist: users may edit their own payout/profile basics only.
        data = {key: request.data[key] for key in ("upi_id", "hostel_block", "pickup_point")
                if key in request.data}
        serializer = UserSerializer(request.user, data=data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)
    return Response(UserSerializer(request.user).data)


@api_view(["GET", "POST"])
@permission_classes([AllowAny])
def email_auth_unavailable(request):
    return Response(
        {"detail": "Email/password sign-in is disabled. Use SASTRA Google Workspace sign-in."},
        status=status.HTTP_410_GONE,
    )


def _promote_to_helper(user):
    if not user.is_staff and user.role == User.Role.CUSTOMER:
        user.role = User.Role.HELPER
        user.save(update_fields=("role",))


@api_view(["POST"])
@permission_classes([AllowAny])
def google_auth(request):
    """Sign in (or create) an account with a Google ID token.

    SASTRA email is Google Workspace, so a verified Google token with
    hd == an allowed college domain IS student verification — the account
    is born is_verified_student=True. First sign-in creates the account
    (role taken from the request); later sign-ins link by email.
    """
    if not settings.GOOGLE_CLIENT_ID:
        return Response({"detail": "Google sign-in is not configured."},
                        status=status.HTTP_503_SERVICE_UNAVAILABLE)
    id_token = str(request.data.get("id_token", "")).strip()
    if not id_token:
        return Response({"detail": "id_token is required."},
                        status=status.HTTP_400_BAD_REQUEST)
    from google.auth.transport import requests as google_requests
    from google.oauth2 import id_token as google_id_token
    try:
        claims = google_id_token.verify_oauth2_token(
            id_token, google_requests.Request(), settings.GOOGLE_CLIENT_ID)
    except ValueError:
        return Response({"detail": "Invalid Google token."},
                        status=status.HTTP_400_BAD_REQUEST)
    email = str(claims.get("email", "")).lower().strip()
    hosted_domain = str(claims.get("hd", "")).lower().strip()
    domains = getattr(settings, "COLLEGE_EMAIL_DOMAINS", [])
    if not claims.get("email_verified") or not email:
        return Response({"detail": "Google account email is not verified."},
                        status=status.HTTP_403_FORBIDDEN)
    if not domains:
        return Response(
            {"detail": "Google sign-in is not configured for a college domain."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )
    if hosted_domain not in domains:
        return Response({"detail": "Sign in with your college Google account."},
                        status=status.HTTP_403_FORBIDDEN)
    requested_role = str(request.data.get("role", "")).lower().strip()
    user = User.objects.filter(email__iexact=email).first()
    if user is None:
        if requested_role not in (User.Role.CUSTOMER, User.Role.HELPER):
            return Response(
                {"detail": "role (customer|helper) is required for first sign-in."},
                status=status.HTTP_400_BAD_REQUEST)
        user = User.objects.create_user(
            username=email, email=email,
            first_name=claims.get("given_name", "")[:150],
            last_name=claims.get("family_name", "")[:150],
            role=requested_role)
        user.set_unusable_password()
        user.save()
    if not user.is_verified_student:
        user.is_verified_student = True
        user.save(update_fields=["is_verified_student"])
    if requested_role == User.Role.HELPER:
        _promote_to_helper(user)
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "user": UserSerializer(user).data})


@api_view(["POST"])
def logout(request):
    Token.objects.filter(user=request.user).delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def collateral_status(request):
    return Response({
        "collateralBalance": request.user.verified_collateral_balance,
        "verifiedCollateralBalance": request.user.verified_collateral_balance,
        "registrationStatus": request.user.helper_registration_status,
        "registrationMessage": request.user.helper_registration_message,
        "role": request.user.role,
        "isVerifiedStudent": request.user.is_verified_student,
    })


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def helper_registration(request):
    if request.method == "POST":
        if not request.user.is_verified_student:
            return Response({"detail": "Verify your college account before registering as a helper."},
                            status=status.HTTP_403_FORBIDDEN)
        if request.user.is_staff:
            return Response({"detail": "Staff accounts cannot register as helpers."},
                            status=status.HTTP_403_FORBIDDEN)
        _promote_to_helper(request.user)
        return Response(UserSerializer(request.user).data)
    if request.user.role != User.Role.HELPER:
        return Response({"detail": "Helper accounts only."}, status=status.HTTP_403_FORBIDDEN)
    from apps.payments.models import CollateralAccountQr, CollateralDeposit
    latest = CollateralDeposit.objects.filter(helper=request.user).order_by("-submitted_at").first()
    qr_available = CollateralAccountQr.objects.filter(image__isnull=False).exists()
    return Response({
        "status": request.user.helper_registration_status,
        "message": request.user.helper_registration_message,
        "verifiedCollateralBalance": request.user.verified_collateral_balance,
        "minimumDeposit": 100,
        "hasHelperQr": request.user.helper_upi_qr_image is not None,
        "depositQrAvailable": qr_available,
        "latestDeposit": ({
            "id": latest.id,
            "amount": latest.amount,
            "kind": latest.kind,
            "status": latest.status,
            "decisionNote": latest.decision_note,
            "submittedAt": latest.submitted_at.isoformat(),
        } if latest else None),
    })


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def upload_helper_qr(request):
    if request.user.role != User.Role.HELPER:
        return Response({"detail": "Helper accounts only."}, status=status.HTTP_403_FORBIDDEN)
    from apps.payments.models import Payment, PaymentStatus
    if Payment.objects.filter(
        request__helper=request.user,
        status__in=(PaymentStatus.PENDING, PaymentStatus.HELD),
    ).exists():
        return Response(
            {"detail": "The QR cannot be changed while an order payment is active."},
            status=status.HTTP_409_CONFLICT,
        )
    from apps.payments.qr import read_qr_image
    try:
        image, content_type = read_qr_image(request.FILES.get("image"))
    except ValueError as error:
        return Response({"detail": str(error)}, status=status.HTTP_400_BAD_REQUEST)
    request.user.helper_upi_qr_image = image
    request.user.helper_upi_qr_content_type = content_type
    request.user.save(update_fields=("helper_upi_qr_image", "helper_upi_qr_content_type"))
    return Response({"hasHelperQr": True})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def helper_order_qr(request, order_id):
    from apps.orders.models import Request
    from apps.payments.models import Payment, PaymentStatus
    order = Request.objects.filter(pk=order_id).first()
    if not order or request.user not in (order.customer, order.helper):
        return Response({"detail": "Order not found."}, status=status.HTTP_404_NOT_FOUND)
    helper = order.helper
    payment = Payment.objects.filter(request=order).first()
    if (not helper or not helper.helper_upi_qr_image or not payment
            or payment.provider != "manual"
            or payment.status not in (PaymentStatus.PENDING, PaymentStatus.HELD)
            or payment.total > 50
            or helper.verified_collateral_balance < 100
            or payment.total > helper.verified_collateral_balance):
        return Response({"detail": "Helper QR is not available."}, status=status.HTTP_404_NOT_FOUND)
    response = HttpResponse(
        bytes(helper.helper_upi_qr_image),
        content_type=helper.helper_upi_qr_content_type,
    )
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


@api_view(["GET"])
@permission_classes([IsAdminUser])
def admin_overview(request):
    from apps.orders.models import Request, OrderStatus
    from apps.reports.models import Report
    return Response({
        "openOrders": Request.objects.filter(status=OrderStatus.OPEN).count(),
        "activeOrders": Request.objects.exclude(
            status__in=[OrderStatus.COMPLETED, OrderStatus.CANCELLED]
        ).count(),
        "totalUsers": User.objects.count(),
        "pendingReports": Report.objects.filter(status=Report.Status.OPEN).count(),
    })


@api_view(["POST"])
@permission_classes([IsAdminUser])
def admin_set_collateral(request, user_id):
    return Response(
        {"detail": "Manual collateral edits are disabled. Review a submitted deposit instead."},
        status=status.HTTP_410_GONE,
    )


@api_view(["GET"])
@permission_classes([IsAdminUser])
def admin_reports_list(request):
    from apps.reports.models import Report
    from apps.reports.views import _serialize
    qs = Report.objects.all().order_by("-created_at")[:50]
    return Response({"reports": [_serialize(r) for r in qs]})


@api_view(["POST"])
@permission_classes([IsAdminUser])
def admin_resolve_report(request, report_id):
    from apps.reports.models import Report
    from apps.reports.views import _serialize
    report = Report.objects.filter(pk=report_id).first()
    if not report:
        return Response({"detail": "Report not found."}, status=status.HTTP_404_NOT_FOUND)
    status_val = request.data.get("status")
    if status_val not in Report.Status.values:
        return Response({"detail": "Invalid status."}, status=status.HTTP_400_BAD_REQUEST)
    blame = request.data.get("blame")
    if blame is not None and blame not in ("customer", "helper"):
        return Response({"detail": "Invalid blame. Use 'customer' or 'helper'."}, status=status.HTTP_400_BAD_REQUEST)
    report.status = status_val
    report.save(update_fields=["status"])
    if blame:
        # Mirror the /admin/ resolve actions: count one problem against the
        # accused party (idempotent per report via ProblemEvent.report).
        from apps.trust.services import record_problem
        from apps.trust.models import ProblemEvent
        accused = report.order.helper if blame == "helper" else report.order.customer
        record_problem(accused, ProblemEvent.Kind.REPORT,
                       order=report.order, report=report)
    return Response(_serialize(report))

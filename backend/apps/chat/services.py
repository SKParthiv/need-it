from django.conf import settings

from apps.payments.providers import get_provider
from .models import ChatMessage

PAYMENT_CARD_TYPE = "payment_card"


def _approved_item_cost(order):
    unavailable = order.items.model.ItemStatus.UNAVAILABLE
    return sum((item.actual_price or 0) * item.quantity
               for item in order.items.exclude(status=unavailable))


def post_payment_card(order, actor):
    """Post the payment card into the order chat when prices are approved.

    The manual pilot uses a helper-uploaded QR. The image is served only
    after the customer prepares a payment and the backend rechecks its cap
    and the helper's verified collateral.

    The fee is customer-chosen at pay time within
    [HELPER_FEE_MIN, HELPER_FEE_MAX]. Latest card wins: a re-approval with
    the same item cost posts nothing; a changed cost posts a fresh card
    that supersedes the old one.
    """
    helper = order.helper
    if helper is None:
        return None
    provider = get_provider()
    pay_mode = "upi_qr" if provider.name == "manual" else "gateway"
    item_cost = _approved_item_cost(order)
    if pay_mode == "upi_qr":
        from apps.users.models import User
        if (helper.helper_registration_status != User.HelperRegistrationStatus.APPROVED
                or helper.verified_collateral_balance < 100):
            notice = "Payment is disabled because the helper's verified collateral is not available."
            if not order.messages.filter(is_system_notice=True, text=notice).exists():
                return ChatMessage.objects.create(
                    request=order, sender=actor, is_system_notice=True, text=notice)
            return None
        if not helper.helper_upi_qr_image:
            notice = "Payment is disabled until the helper uploads a payment QR."
            if not order.messages.filter(is_system_notice=True, text=notice).exists():
                return ChatMessage.objects.create(
                    request=order, sender=actor, is_system_notice=True, text=notice)
            return None
        if (item_cost + settings.HELPER_FEE_MIN > 50
                or item_cost + settings.HELPER_FEE_MIN > helper.verified_collateral_balance):
            notice = "Payment is disabled: this order exceeds the ₹50 total demo limit or verified collateral."
            if not order.messages.filter(is_system_notice=True, text=notice).exists():
                return ChatMessage.objects.create(
                    request=order, sender=actor, is_system_notice=True, text=notice)
            return None
    latest = (order.messages.filter(is_system_notice=True)
              .exclude(card__isnull=True).order_by("-created_at").first())
    if latest and latest.card.get("type") == PAYMENT_CARD_TYPE \
            and latest.card.get("itemCost") == item_cost \
            and latest.card.get("payMode") == pay_mode:
        return latest  # nothing changed — no duplicate card
    card = {
        "type": PAYMENT_CARD_TYPE,
        "orderId": order.pk,
        "payMode": pay_mode,
        "itemCost": item_cost,
        "feeMin": settings.HELPER_FEE_MIN,
        "feeMax": settings.HELPER_FEE_MAX,
        "suggestedFee": settings.HELPER_FEE_MIN,
        "currency": "INR",
        "note": f"Need It order #{order.pk}",
    }
    if pay_mode == "upi_qr":
        card["maximumTotal"] = 50
        card["helperQrUrl"] = f"/api/orders/{order.pk}/helper-qr/"
        text = (
            "Pay the helper directly by UPI using the helper-uploaded QR. "
            "The total, including the helper fee, cannot exceed ₹50. "
            "Need It does not collect or hold this payment; verify the recipient "
            "before sending and mark the transfer in the app."
        )
    else:
        text = "Payment card — follow the configured provider's payment instructions."
    return ChatMessage.objects.create(
        request=order, sender=actor, is_system_notice=True,
        text=text, card=card)

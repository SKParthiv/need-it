import re

from django.conf import settings
from django.utils import timezone
from rest_framework import serializers
from .models import OrderStatus, Request, RequestItem


NON_VEGETARIAN_TERMS = (
    "chicken", "meat", "mutton", "fish", "egg", "eggs", "non veg", "nonveg",
    "beef", "pork", "seafood", "prawn", "prawns", "shrimp", "crab", "shawarma",
    "lamb", "goat", "turkey", "duck", "bacon", "ham", "sausage", "salami",
    "pepperoni", "tuna", "sardine", "anchovy", "squid", "octopus", "lobster",
)


def _normalize_policy_text(value):
    return f" {re.sub(r'[\\W_]+', ' ', value.casefold()).strip()} "


def find_prohibited_item_term(value):
    normalized = _normalize_policy_text(value)
    terms = (*NON_VEGETARIAN_TERMS, *getattr(settings, "PROHIBITED_ITEMS", []))
    for term in terms:
        normalized_term = _normalize_policy_text(str(term)).strip()
        if normalized_term and f" {normalized_term} " in normalized:
            return str(term)
    return None


class RequestItemSerializer(serializers.ModelSerializer):
    expectedPrice = serializers.IntegerField(source="expected_price")
    actualPrice = serializers.IntegerField(source="actual_price", allow_null=True, required=False)
    replacementProposal = serializers.JSONField(source="replacement_proposal", allow_null=True, required=False)
    evidencePhotoUrl = serializers.URLField(source="evidence_photo_url", read_only=True)
    priceApproved = serializers.BooleanField(source="price_approved", read_only=True)

    def validate_name(self, value):
        if find_prohibited_item_term(value):
            raise serializers.ValidationError("Prohibited campus items cannot be requested.")
        return value

    def validate_notes(self, value):
        if find_prohibited_item_term(value):
            raise serializers.ValidationError("Prohibited campus items cannot appear in item notes.")
        return value

    class Meta:
        model = RequestItem
        fields = ("id", "name", "quantity", "expectedPrice", "actualPrice",
                  "notes", "status", "replacementProposal", "evidencePhotoUrl",
                  "priceApproved")
        read_only_fields = ("id", "actualPrice", "status", "replacementProposal")


class RequestSerializer(serializers.ModelSerializer):
    items = RequestItemSerializer(many=True)
    neededBy = serializers.DateTimeField(source="needed_by")
    proposedNeededBy = serializers.DateTimeField(source="proposed_needed_by", read_only=True)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)
    pickupPoint = serializers.CharField(source="pickup_point")
    isUrgent = serializers.BooleanField(source="is_urgent", required=False)
    expectedTotal = serializers.IntegerField(source="expected_total")
    customerName = serializers.CharField(source="customer.get_full_name", read_only=True)
    helperId = serializers.IntegerField(source="helper_id", read_only=True, allow_null=True)
    handoverCode = serializers.SerializerMethodField()

    class Meta:
        model = Request
        fields = ("id", "customerName", "neededBy", "proposedNeededBy", "isUrgent", "pickupPoint",
                  "expectedTotal", "status", "createdAt", "helperId", "items",
                  "handoverCode")
        read_only_fields = ("id", "customerName", "status", "createdAt", "helperId")

    def get_handoverCode(self, obj):
        """The OTP is money: it releases payment and completes the order when
        the helper enters it. So it renders ONLY for the customer, and only
        once the order is awaiting handover. The helper must receive it
        physically — never through the API."""
        user = self.context["request"].user
        if user.id == obj.customer_id and obj.status in (
                OrderStatus.PURCHASED, OrderStatus.HANDED_OVER, OrderStatus.COMPLETED):
            return obj.handover_code or None
        return None

    def validate_items(self, items):
        if not items:
            raise serializers.ValidationError("At least one item is required.")
        return items

    def validate_neededBy(self, value):
        if value <= timezone.now():
            raise serializers.ValidationError("Choose a delivery deadline in the future.")
        return value

    def create(self, validated_data):
        items = validated_data.pop("items")
        request = Request.objects.create(customer=self.context["request"].user, **validated_data)
        RequestItem.objects.bulk_create(
            [RequestItem(request=request, **item) for item in items]
        )
        return request

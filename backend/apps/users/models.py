from django.contrib.auth.models import AbstractUser
from django.core.validators import RegexValidator
from django.db import models


class User(AbstractUser):
    class Role(models.TextChoices):
        CUSTOMER = "customer", "Customer"
        HELPER = "helper", "Helper"

    class HelperRegistrationStatus(models.TextChoices):
        NOT_SUBMITTED = "not_submitted", "Not submitted"
        PENDING = "pending", "Pending review"
        APPROVED = "approved", "Approved"
        DECLINED = "declined", "Declined"
        NEEDS_TOP_UP = "needs_top_up", "Collateral below minimum"

    role = models.CharField(max_length=10, choices=Role.choices, default=Role.CUSTOMER)
    hostel_block = models.CharField(max_length=60, blank=True)
    pickup_point = models.CharField(max_length=120, blank=True)
    is_verified_student = models.BooleanField(default=False)  # college email verified
    policy_accepted_at = models.DateTimeField(null=True, blank=True)
    upi_id = models.CharField(
        max_length=80, blank=True,
        validators=[RegexValidator(
            r"^[\w.\-]{2,64}@[a-zA-Z][a-zA-Z0-9]{1,30}$",
            "Enter a valid UPI ID.")],
        help_text="Helper payout address — founders settle payouts to this UPI ID.",
    )
    collateral_balance = models.PositiveIntegerField(
        default=0,
        help_text="Deprecated unverified application value; never use as money or order coverage.",
    )
    legacy_collateral_value = models.PositiveIntegerField(
        default=0,
        help_text="Preserved pre-D15 application value; not verified funds.",
    )
    verified_collateral_balance = models.PositiveIntegerField(
        default=0,
        help_text="Staff-verified helper funds available for manual reimbursement.",
    )
    helper_registration_status = models.CharField(
        max_length=20,
        choices=HelperRegistrationStatus.choices,
        default=HelperRegistrationStatus.NOT_SUBMITTED,
        db_index=True,
    )
    helper_registration_message = models.CharField(max_length=300, blank=True)
    helper_upi_qr_image = models.BinaryField(null=True, blank=True)
    helper_upi_qr_content_type = models.CharField(max_length=32, blank=True)


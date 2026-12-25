from django.urls import path
from . import views
from .webhooks import razorpay_webhook
urlpatterns = [
    path("orders/<int:order_id>/payment-status/", views.payment_status),
    path("orders/<int:order_id>/pay/", views.pay),
    path("orders/<int:order_id>/confirm-payment/", views.confirm),
    path("collateral-deposit-qr/", views.collateral_deposit_qr),
    path("collateral-deposits/", views.collateral_deposits),
    path("admin/collateral-deposit-qr/", views.admin_collateral_deposit_qr),
    path("admin/collateral-deposits/", views.admin_collateral_deposits),
    path("admin/collateral-deposits/<int:deposit_id>/decision/", views.admin_decide_collateral_deposit),
    path("admin/reimbursements/", views.admin_reimbursements),
    path("admin/reimbursements/<int:case_id>/decision/", views.admin_decide_reimbursement),
    path("webhooks/payment/", razorpay_webhook),
    path("admin/payouts/", views.admin_payouts),
    path("admin/payouts/<int:payout_id>/mark-paid/", views.admin_mark_payout_paid),
    path("earnings/", views.earnings),
]

from django.test import override_settings
from rest_framework.test import APITestCase
from .models import User


class LegacyEmailAuthTests(APITestCase):
    def test_email_password_and_verification_endpoints_are_disabled(self):
        responses = (
            self.client.post("/api/auth/register/"),
            self.client.post("/api/auth/login/"),
            self.client.post("/api/auth/resend-verification/"),
            self.client.post("/api/auth/verify-email/"),
            self.client.get("/api/auth/verify/?token=unused"),
        )
        for response in responses:
            with self.subTest(path=response.request["PATH_INFO"]):
                self.assertEqual(response.status_code, 410)
                self.assertIn("Google Workspace", response.data["detail"])


class GoogleAuthTests(APITestCase):
    def _claims(self, email="student1@example.com", hd="sastra.ac.in",
                verified=True):
        return {"email": email, "email_verified": verified, "hd": hd,
                "given_name": "Test", "family_name": "Student"}

    def _post(self, claims, role="customer"):
        from unittest.mock import patch
        with self.settings(GOOGLE_CLIENT_ID="test-client-id",
                           COLLEGE_EMAIL_DOMAINS=["sastra.ac.in"]), \
             patch("google.oauth2.id_token.verify_oauth2_token",
                   return_value=claims):
            body = {"id_token": "fake.jwt.here"}
            if role is not None:
                body["role"] = role
            return self.client.post("/api/auth/google/", body, format="json")

    def test_first_signin_creates_verified_user(self):
        resp = self._post(self._claims())
        self.assertEqual(resp.status_code, 200)
        self.assertIn("token", resp.json())
        user = User.objects.get(email="student1@example.com")
        self.assertTrue(user.is_verified_student)
        self.assertEqual(user.role, "customer")
        self.assertEqual(user.first_name, "Test")

    def test_returning_signin_links_existing_account(self):
        existing = User.objects.create_user(
            username="student1@example.com", email="student1@example.com",
            password="pw", role="helper")
        resp = self._post(self._claims(), role=None)
        self.assertEqual(resp.status_code, 200)
        existing.refresh_from_db()
        self.assertTrue(existing.is_verified_student)
        self.assertEqual(existing.role, "helper")  # role NOT overwritten
        self.assertEqual(User.objects.count(), 1)

    def test_existing_customer_can_choose_helper_role(self):
        existing = User.objects.create_user(
            username="student1@example.com", email="student1@example.com",
            password="pw", role="customer")
        response = self._post(self._claims(), role="helper")
        self.assertEqual(response.status_code, 200)
        existing.refresh_from_db()
        self.assertEqual(existing.role, "helper")
        self.assertEqual(response.json()["user"]["role"], "helper")

    def test_helper_selection_does_not_change_staff_role(self):
        existing = User.objects.create_user(
            username="student1@example.com", email="student1@example.com",
            password="pw", role="customer", is_staff=True)
        response = self._post(self._claims(), role="helper")
        self.assertEqual(response.status_code, 200)
        existing.refresh_from_db()
        self.assertEqual(existing.role, "customer")
        self.assertTrue(existing.is_staff)

    def test_first_signin_requires_role(self):
        resp = self._post(self._claims(), role=None)
        self.assertEqual(resp.status_code, 400)

    def test_wrong_hosted_domain_rejected(self):
        resp = self._post(self._claims(email="someone@gmail.com", hd="gmail.com"))
        self.assertEqual(resp.status_code, 403)

    def test_missing_hosted_domain_rejected_even_for_allowed_email_suffix(self):
        resp = self._post(self._claims(hd=""))
        self.assertEqual(resp.status_code, 403)

    def test_empty_domain_allowlist_fails_closed(self):
        from unittest.mock import patch
        claims = self._claims()
        with self.settings(GOOGLE_CLIENT_ID="test-client-id",
                           COLLEGE_EMAIL_DOMAINS=[]), \
             patch("google.oauth2.id_token.verify_oauth2_token",
                   return_value=claims):
            resp = self.client.post(
                "/api/auth/google/", {"id_token": "fake.jwt.here"}, format="json"
            )
        self.assertEqual(resp.status_code, 503)

    def test_unverified_google_email_rejected(self):
        resp = self._post(self._claims(verified=False))
        self.assertEqual(resp.status_code, 403)

    def test_invalid_token_rejected(self):
        from unittest.mock import patch
        with self.settings(GOOGLE_CLIENT_ID="test-client-id"), \
             patch("google.oauth2.id_token.verify_oauth2_token",
                   side_effect=ValueError("bad token")):
            resp = self.client.post("/api/auth/google/",
                                    {"id_token": "garbage"}, format="json")
        self.assertEqual(resp.status_code, 400)

    def test_unconfigured_google_auth_503s(self):
        with self.settings(GOOGLE_CLIENT_ID=""):
            resp = self.client.post("/api/auth/google/",
                                    {"id_token": "x"}, format="json")
        self.assertEqual(resp.status_code, 503)


class EnsureAdminCommandTests(APITestCase):
    def test_creates_superuser_from_env(self):
        from django.core.management import call_command
        env = {"ADMIN_EMAIL": "admin@example.com", "ADMIN_PASSWORD": "TestPass123!"}
        with self.settings(), __import__("unittest").mock.patch.dict("os.environ", env):
            call_command("ensure_admin")
        admin = User.objects.get(email="admin@example.com")
        self.assertTrue(admin.is_superuser and admin.is_staff and admin.is_verified_student)
        self.assertTrue(admin.check_password("TestPass123!"))

    def test_noop_without_env(self):
        from django.core.management import call_command
        with __import__("unittest").mock.patch.dict("os.environ", {}, clear=False):
            import os
            os.environ.pop("ADMIN_EMAIL", None)
            os.environ.pop("ADMIN_PASSWORD", None)
            call_command("ensure_admin")
        self.assertEqual(User.objects.filter(is_superuser=True).count(), 0)

    def test_existing_user_not_clobbered(self):
        from django.core.management import call_command
        user = User.objects.create_user(
            username="admin@example.com", email="admin@example.com", password="original")
        with __import__("unittest").mock.patch.dict(
                "os.environ", {"ADMIN_EMAIL": "admin@example.com", "ADMIN_PASSWORD": "new"}):
            call_command("ensure_admin")
        user.refresh_from_db()
        self.assertTrue(user.is_superuser)
        self.assertTrue(user.check_password("original"))  # password untouched


class ProfilePatchTests(APITestCase):
    def test_me_patch_sets_upi_id(self):
        user = User.objects.create_user("p1", password="x")
        self.client.force_authenticate(user=user)
        resp = self.client.patch("/api/me/", {"upi_id": "student@example"}, format="json")
        self.assertEqual(resp.status_code, 200)
        user.refresh_from_db()
        self.assertEqual(user.upi_id, "student@example")

    def test_me_patch_rejects_bad_upi_id(self):
        user = User.objects.create_user("p2", password="x")
        self.client.force_authenticate(user=user)
        resp = self.client.patch("/api/me/", {"upi_id": "not-a-upi-id"}, format="json")
        self.assertEqual(resp.status_code, 400)
        user.refresh_from_db()
        self.assertEqual(user.upi_id, "")


class HelperEnrollmentTests(APITestCase):
    def test_customer_can_start_helper_registration(self):
        user = User.objects.create_user(
            "student1@example.com", password="x", role="customer",
            is_verified_student=True)
        self.client.force_authenticate(user=user)
        response = self.client.post("/api/helper-registration/")
        self.assertEqual(response.status_code, 200)
        user.refresh_from_db()
        self.assertEqual(user.role, "helper")
        self.assertEqual(response.json()["role"], "helper")

    def test_unverified_customer_cannot_promote_to_helper(self):
        user = User.objects.create_user("student1@example.com", password="x")
        self.client.force_authenticate(user=user)
        response = self.client.post("/api/helper-registration/")
        self.assertEqual(response.status_code, 403)
        user.refresh_from_db()
        self.assertEqual(user.role, "customer")


class AdminCollateralTests(APITestCase):
    def test_manual_collateral_adjustment_is_disabled(self):
        admin = User.objects.create_user("admin@example.com", is_staff=True)
        helper = User.objects.create_user("helper@example.com", role="helper")
        self.client.force_authenticate(user=admin)
        response = self.client.post(
            f"/api/admin/collateral/{helper.pk}/",
            {"amount": 500},
            format="json",
        )
        self.assertEqual(response.status_code, 410)
        helper.refresh_from_db()
        self.assertEqual(helper.verified_collateral_balance, 0)

    def test_me_patch_cannot_escalate(self):
        user = User.objects.create_user("p3", password="x", role="customer")
        self.client.force_authenticate(user=user)
        resp = self.client.patch("/api/me/", {"role": "helper", "is_staff": True}, format="json")
        user.refresh_from_db()
        self.assertEqual(user.role, "customer")  # whitelist silently drops the rest
        self.assertFalse(user.is_staff)

    def test_collateral_status_endpoint(self):
        user = User.objects.create_user("u-col", password="x", role="helper", is_verified_student=True)
        self.client.force_authenticate(user=user)
        resp = self.client.get("/api/collateral/")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["collateralBalance"], 0)
        self.assertEqual(resp.json()["verifiedCollateralBalance"], 0)

    def test_admin_endpoints_require_staff(self):
        regular_user = User.objects.create_user("reg", password="x")
        self.client.force_authenticate(user=regular_user)
        resp = self.client.get("/api/admin/overview/")
        self.assertEqual(resp.status_code, 403)

        staff_user = User.objects.create_user("staff", password="x", is_staff=True)
        self.client.force_authenticate(user=staff_user)
        resp = self.client.get("/api/admin/overview/")
        self.assertEqual(resp.status_code, 200)
        self.assertIn("openOrders", resp.json())


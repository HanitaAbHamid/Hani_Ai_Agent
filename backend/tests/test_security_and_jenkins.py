import base64
import os
import unittest

os.environ.setdefault("JWT_SECRET", "test-only-jwt-secret-with-at-least-32-bytes")
os.environ.setdefault(
    "CREDENTIAL_ENCRYPTION_KEY",
    base64.urlsafe_b64encode(b"t" * 32).decode().rstrip("="),
)
os.environ.setdefault("INTEGRATION_ALLOWED_HOSTS", "jenkins.test")

import httpx
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import main
from app.config import get_settings
from app.database import Base, get_db
from app.integrations.jenkins import JenkinsAdapter
from app.security import decrypt_credentials, encrypt_credentials, hash_password, verify_password


class ChatProviderDiagnosticsTests(unittest.TestCase):
    def test_provider_error_hint_exposes_only_safe_code_and_type(self):
        response = httpx.Response(
            403,
            json={
                "error": {
                    "code": "unsupported_country_region_territory",
                    "type": "access_terminated",
                    "message": "sensitive provider detail",
                }
            },
        )

        hint = main._provider_error_hint(response)

        self.assertEqual(
            hint,
            " (code=unsupported_country_region_territory, type=access_terminated)",
        )
        self.assertNotIn("sensitive provider detail", hint)

    def test_provider_error_hint_ignores_untrusted_values(self):
        response = httpx.Response(403, json={"error": {"code": "do not expose this"}})

        self.assertEqual(main._provider_error_hint(response), "")


class SecurityTests(unittest.TestCase):
    def test_credential_ciphertext_round_trips_without_exposing_secret(self):
        secret = "token-that-must-not-be-stored-in-plaintext"
        encrypted = encrypt_credentials({"token": secret})
        self.assertNotIn(secret.encode(), encrypted)
        self.assertEqual(decrypt_credentials(encrypted), {"token": secret})

    def test_password_hash_uses_salt_and_verifies(self):
        stored = hash_password("correct horse battery staple")
        self.assertTrue(verify_password("correct horse battery staple", stored))
        self.assertFalse(verify_password("wrong password", stored))


class RegistrationApiTests(unittest.TestCase):
    def setUp(self):
        self.previous_registration_setting = main.settings.allow_registration
        main.settings.allow_registration = True
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        test_session = sessionmaker(bind=self.engine, autoflush=False, expire_on_commit=False)

        def override_get_db():
            db = test_session()
            try:
                yield db
            finally:
                db.close()

        main.app.dependency_overrides[get_db] = override_get_db
        self.client = TestClient(main.app)

    def tearDown(self):
        self.client.close()
        main.app.dependency_overrides.clear()
        main.settings.allow_registration = self.previous_registration_setting
        self.engine.dispose()

    def test_new_user_can_register_and_sign_in(self):
        self.assertTrue(self.client.get("/auth/config").json()["registration_enabled"])
        registration = self.client.post(
            "/auth/register",
            json={"email": "new-user@example.test", "password": "test-only-strong-password"},
        )
        self.assertEqual(registration.status_code, 201, registration.text)
        self.assertEqual(registration.json()["email"], "new-user@example.test")

        headers = {"Authorization": f"Bearer {registration.json()['access_token']}"}
        profile = self.client.get("/auth/me", headers=headers)
        self.assertEqual(profile.status_code, 200)
        self.assertEqual(profile.json()["role"], "user")

        login = self.client.post(
            "/auth/login",
            json={"email": "new-user@example.test", "password": "test-only-strong-password"},
        )
        self.assertEqual(login.status_code, 200, login.text)

    def test_registration_rejects_duplicate_email_and_short_password(self):
        payload = {"email": "new-user@example.test", "password": "test-only-strong-password"}
        self.assertEqual(self.client.post("/auth/register", json=payload).status_code, 201)
        self.assertEqual(self.client.post("/auth/register", json=payload).status_code, 409)
        self.assertEqual(
            self.client.post(
                "/auth/register",
                json={"email": "another@example.test", "password": "short"},
            ).status_code,
            422,
        )


class JenkinsAdapterTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        get_settings.cache_clear()

    def test_connection_requires_allowlisted_https_host(self):
        adapter = JenkinsAdapter()
        self.assertEqual(
            adapter.prepare_connection("https://jenkins.test/ci", {"username": "user", "api_token": "token"})[0],
            "https://jenkins.test/ci",
        )
        with self.assertRaises(ValueError):
            adapter.prepare_connection("http://jenkins.test", {"username": "user", "api_token": "token"})
        with self.assertRaises(ValueError):
            adapter.prepare_connection("https://unlisted.test", {"username": "user", "api_token": "token"})

    async def test_build_is_reported_queued_only_after_same_origin_queue_verification(self):
        calls = []

        async def handler(request):
            calls.append(request)
            if request.url.path.endswith("/crumbIssuer/api/json"):
                return httpx.Response(404)
            if request.method == "POST":
                return httpx.Response(201, headers={"Location": "/queue/item/23/"})
            if request.url.path == "/queue/item/23/api/json":
                return httpx.Response(200, json={"cancelled": False})
            return httpx.Response(404)

        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            result = await JenkinsAdapter().trigger_build(
                client, "https://jenkins.test", {"username": "user", "api_token": "secret"}, "folder/build"
            )
        self.assertEqual(result["state"], "queued")
        self.assertEqual(calls[-1].url.host, "jenkins.test")
        self.assertEqual(calls[-1].url.path, "/queue/item/23/api/json")

    async def test_build_rejects_queue_url_on_another_origin(self):
        requested_hosts = []

        async def handler(request):
            requested_hosts.append(request.url.host)
            if request.url.path.endswith("/crumbIssuer/api/json"):
                return httpx.Response(404)
            return httpx.Response(201, headers={"Location": "https://attacker.test/queue/item/1/"})

        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            with self.assertRaisesRegex(RuntimeError, "outside the connected server"):
                await JenkinsAdapter().trigger_build(
                    client, "https://jenkins.test", {"username": "user", "api_token": "secret"}, "deploy"
                )
        self.assertEqual(requested_hosts, ["jenkins.test", "jenkins.test"])


if __name__ == "__main__":
    unittest.main()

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

from app.config import get_settings
from app.integrations.jenkins import JenkinsAdapter
from app.security import decrypt_credentials, encrypt_credentials, hash_password, verify_password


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

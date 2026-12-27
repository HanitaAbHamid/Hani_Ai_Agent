import httpx
from urllib.parse import quote, urljoin, urlsplit

from app.config import get_settings
from app.integrations.base import ConnectionIdentity


def _auth(credentials: dict[str, str]) -> tuple[str, str]:
    return credentials.get("username", ""), credentials.get("api_token", "")


class JenkinsAdapter:
    slug = "jenkins"
    name = "Jenkins"
    description = "Builds and delivery pipelines"
    base_url_label = "HTTPS server URL"
    connection_fields = [
        {"name": "username", "label": "Username", "secret": False},
        {"name": "api_token", "label": "API token", "secret": True},
    ]

    def prepare_connection(self, base_url: str, credentials: dict[str, str]) -> tuple[str, dict[str, str]]:
        if set(credentials) != {"username", "api_token"} or not all(credentials.values()):
            raise ValueError("Provide only a Jenkins username and API token")
        try:
            parsed = urlsplit(base_url)
            parsed.port
        except ValueError as exc:
            raise ValueError("Invalid Jenkins URL") from exc
        if (
            parsed.scheme != "https"
            or not parsed.hostname
            or parsed.username
            or parsed.password
            or parsed.query
            or parsed.fragment
            or parsed.hostname.lower() not in get_settings().allowed_integration_hosts
        ):
            raise ValueError(
                "Jenkins URL must use HTTPS and a hostname configured in INTEGRATION_ALLOWED_HOSTS"
            )
        return base_url.rstrip("/"), credentials

    async def verify(self, client: httpx.AsyncClient, base_url: str, credentials: dict[str, str]) -> ConnectionIdentity:
        response = await client.get(
            f"{base_url.rstrip('/')}/api/json",
            params={"tree": "nodeName"},
            auth=_auth(credentials),
        )
        response.raise_for_status()
        payload = response.json()
        if not isinstance(payload, dict):
            raise ValueError("Jenkins returned an invalid connection response")
        node_name = payload.get("nodeName")
        return ConnectionIdentity(node_name if isinstance(node_name, str) and node_name else base_url)

    async def discover(self, client: httpx.AsyncClient, base_url: str, credentials: dict[str, str]) -> list[dict]:
        response = await client.get(
            f"{base_url.rstrip('/')}/api/json",
            params={"tree": "jobs[name,color,url]"},
            auth=_auth(credentials),
        )
        response.raise_for_status()
        payload = response.json()
        jobs = payload.get("jobs") if isinstance(payload, dict) else None
        if not isinstance(jobs, list):
            raise ValueError("Jenkins returned an invalid job list")
        if any(not isinstance(job, dict) or not isinstance(job.get("name"), str) for job in jobs):
            raise ValueError("Jenkins returned an invalid job record")
        return jobs

    async def trigger_build(
        self, client: httpx.AsyncClient, base_url: str, credentials: dict[str, str], job_name: str
    ) -> dict:
        segments = [segment for segment in job_name.strip("/").split("/") if segment]
        if not segments or any(segment in {".", ".."} for segment in segments):
            raise ValueError("Invalid Jenkins job path")
        job_path = "/".join(f"job/{quote(segment, safe='')}" for segment in segments)
        root = base_url.rstrip("/")
        crumb_response = await client.get(
            f"{root}/crumbIssuer/api/json", auth=_auth(credentials)
        )
        headers = {}
        if crumb_response.status_code == 200:
            crumb = crumb_response.json()
            if not isinstance(crumb, dict) or not crumb.get("crumbRequestField") or not crumb.get("crumb"):
                raise ValueError("Jenkins returned an invalid CSRF crumb")
            headers[crumb["crumbRequestField"]] = crumb["crumb"]
        elif crumb_response.status_code not in {404, 403}:
            crumb_response.raise_for_status()

        response = await client.post(
            f"{root}/{job_path}/build", auth=_auth(credentials), headers=headers
        )
        response.raise_for_status()
        queue_url = response.headers.get("Location")
        if response.status_code not in {200, 201, 202} or not queue_url:
            raise RuntimeError("Jenkins did not return a verifiable build queue location")

        queue_url = urljoin(f"{root}/", queue_url)
        expected_origin = urlsplit(root)
        actual_origin = urlsplit(queue_url)
        try:
            expected_port = expected_origin.port or 443
            actual_port = actual_origin.port or 443
        except ValueError as exc:
            raise RuntimeError("Jenkins returned an invalid queue URL") from exc
        if (
            actual_origin.scheme != expected_origin.scheme
            or actual_origin.hostname != expected_origin.hostname
            or actual_port != expected_port
            or actual_origin.username
            or actual_origin.password
        ):
            raise RuntimeError("Jenkins returned a queue URL outside the connected server")
        # Confirm the queue item exists before reporting that the build was accepted.
        queue_check = await client.get(f"{queue_url.rstrip('/')}/api/json", auth=_auth(credentials))
        queue_check.raise_for_status()
        queue_data = queue_check.json()
        if not isinstance(queue_data, dict):
            raise ValueError("Jenkins returned an invalid queue item")
        if queue_data.get("cancelled", False):
            raise RuntimeError("Jenkins cancelled the build before it entered the queue")
        return {
            "state": "queued",
            "job": job_name,
            "queue_url": queue_url,
        }

import httpx

from app.integrations.base import ConnectionIdentity


class GitHubAdapter:
    slug = "github"
    name = "GitHub"
    description = "Repositories and source control"
    base_url_label = ""
    connection_fields = [{"name": "token", "label": "Personal access token", "secret": True}]
    api_url = "https://api.github.com"

    def prepare_connection(self, base_url: str, credentials: dict[str, str]) -> tuple[str, dict[str, str]]:
        if base_url:
            raise ValueError("GitHub uses the official API URL; a custom server URL is not accepted")
        if set(credentials) != {"token"} or not credentials["token"]:
            raise ValueError("Provide only a non-empty GitHub token")
        return "", credentials

    async def verify(self, client: httpx.AsyncClient, base_url: str, credentials: dict[str, str]) -> ConnectionIdentity:
        token = credentials.get("token", "")
        response = await client.get(
            f"{self.api_url}/user",
            headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"},
        )
        response.raise_for_status()
        payload = response.json()
        login = payload.get("login") if isinstance(payload, dict) else None
        if not isinstance(login, str) or not login:
            raise ValueError("GitHub returned an invalid account identity")
        return ConnectionIdentity(login)

    async def discover(self, client: httpx.AsyncClient, base_url: str, credentials: dict[str, str]) -> list[dict]:
        response = await client.get(
            f"{self.api_url}/user/repos",
            params={"sort": "updated", "per_page": 50},
            headers={
                "Authorization": f"Bearer {credentials['token']}",
                "Accept": "application/vnd.github+json",
            },
        )
        response.raise_for_status()
        repositories = response.json()
        if not isinstance(repositories, list):
            raise ValueError("GitHub returned an invalid repository list")
        try:
            return [
                {"name": repo["full_name"], "private": repo["private"], "url": repo["html_url"]}
                for repo in repositories
            ]
        except (KeyError, TypeError) as exc:
            raise ValueError("GitHub returned an invalid repository record") from exc

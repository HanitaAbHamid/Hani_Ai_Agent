from dataclasses import dataclass
from typing import Protocol

import httpx


@dataclass
class ConnectionIdentity:
    external_identity: str


class IntegrationAdapter(Protocol):
    slug: str
    name: str
    description: str
    base_url_label: str
    connection_fields: list[dict[str, str | bool]]

    def prepare_connection(self, base_url: str, credentials: dict[str, str]) -> tuple[str, dict[str, str]]: ...

    async def verify(self, client: httpx.AsyncClient, base_url: str, credentials: dict[str, str]) -> ConnectionIdentity: ...

    async def discover(self, client: httpx.AsyncClient, base_url: str, credentials: dict[str, str]) -> list[dict]: ...

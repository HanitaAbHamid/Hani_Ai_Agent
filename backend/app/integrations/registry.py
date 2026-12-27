from importlib.metadata import entry_points

from app.integrations.github import GitHubAdapter
from app.integrations.jenkins import JenkinsAdapter


ADAPTERS = {
    adapter.slug: adapter
    for adapter in (GitHubAdapter(), JenkinsAdapter())
}
for extension in entry_points(group="hani.integrations"):
    adapter = extension.load()()
    if not getattr(adapter, "slug", None) or not getattr(adapter, "name", None):
        raise RuntimeError(f"Integration extension {extension.name} has no slug or name")
    if adapter.slug in ADAPTERS:
        raise RuntimeError(f"Duplicate integration adapter registered for {adapter.slug}")
    ADAPTERS[adapter.slug] = adapter

SUPPORTED_INTEGRATIONS = [
    {
        "slug": adapter.slug,
        "name": adapter.name,
        "description": getattr(adapter, "description", "Provider integration"),
        "base_url_label": getattr(adapter, "base_url_label", ""),
        "connection_fields": getattr(adapter, "connection_fields", []),
        "available": True,
    }
    for adapter in ADAPTERS.values()
]


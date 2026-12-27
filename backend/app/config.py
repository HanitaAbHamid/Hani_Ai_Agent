from functools import lru_cache
from urllib.parse import urlsplit

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://hani:hani@localhost:5432/hani"
    jwt_secret: str
    credential_encryption_key: str
    bootstrap_email: str = ""
    bootstrap_password: str = ""
    allow_registration: bool = False
    frontend_origin: str = "http://localhost:5173"
    integration_allowed_hosts: str = ""
    request_timeout_seconds: float = 15
    ai_provider_base_url: str = ""
    ai_provider_api_key: str = ""
    ai_model: str = ""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @field_validator("jwt_secret")
    @classmethod
    def validate_jwt_secret(cls, value: str) -> str:
        if len(value.encode()) < 32:
            raise ValueError("JWT_SECRET must contain at least 32 bytes")
        return value

    @model_validator(mode="after")
    def validate_ai_provider(self) -> "Settings":
        configured = (self.ai_provider_base_url, self.ai_provider_api_key, self.ai_model)
        if any(configured) and not all(configured):
            raise ValueError("Configure AI_PROVIDER_BASE_URL, AI_PROVIDER_API_KEY, and AI_MODEL together")
        if self.ai_provider_base_url:
            parsed = urlsplit(self.ai_provider_base_url)
            if (
                parsed.scheme != "https"
                or not parsed.hostname
                or parsed.username
                or parsed.password
                or parsed.query
                or parsed.fragment
            ):
                raise ValueError("AI_PROVIDER_BASE_URL must be a credential-free HTTPS URL")
        return self

    @property
    def allowed_integration_hosts(self) -> set[str]:
        return {
            host.strip().lower()
            for host in self.integration_allowed_hosts.split(",")
            if host.strip()
        }


@lru_cache
def get_settings() -> Settings:
    return Settings()

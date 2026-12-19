"""Server-only settings for Google OpenID Connect authentication."""

from __future__ import annotations

from functools import lru_cache
from typing import Annotated
from urllib.parse import urlparse

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

HTTPS_URL_FIELDS = (
    "authorization_url",
    "token_url",
    "jwks_url",
    "callback_uri",
    "app_origin",
)


class GoogleAuthSettings(BaseSettings):
    """Validated server-side Google OIDC adapter settings."""

    model_config = SettingsConfigDict(
        env_prefix="GOOGLE_AUTH_",
        extra="ignore",
    )

    authorization_url: str = Field(default="")
    token_url: str = Field(default="")
    jwks_url: str = Field(default="")
    issuer: str = Field(default="")
    client_id: str = Field(default="")
    client_secret: str = Field(default="")
    callback_uri: str = Field(default="")
    app_origin: str = Field(default="")
    approved_subject: str = Field(default="")
    session_duration_seconds: Annotated[int, Field(gt=0)] = 3600
    transaction_ttl_seconds: Annotated[int, Field(gt=0, le=600)] = 300

    @field_validator(
        "authorization_url",
        "token_url",
        "jwks_url",
        "issuer",
        "client_id",
        "client_secret",
        "callback_uri",
        "app_origin",
        "approved_subject",
    )
    @classmethod
    def _require_value(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Google authentication setting is required.")
        return cleaned

    @model_validator(mode="after")
    def _validate_urls(self) -> GoogleAuthSettings:
        for field_name in HTTPS_URL_FIELDS:
            value = getattr(self, field_name)
            parsed = urlparse(value)
            if parsed.scheme != "https" or not parsed.netloc:
                raise ValueError(
                    f"{field_name} must be an absolute HTTPS URL.",
                )

        origin = urlparse(self.app_origin)
        if origin.path not in ("", "/") or origin.query or origin.fragment:
            raise ValueError("app_origin must contain only scheme and host.")
        return self


@lru_cache
def load_google_auth_settings() -> GoogleAuthSettings:
    """Load validated Google authentication settings from the environment."""
    return GoogleAuthSettings()

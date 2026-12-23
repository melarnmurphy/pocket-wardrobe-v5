"""Settings from environment variables, checked once at start-up."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Self

import jwt
from pydantic import (
    AliasChoices,
    AnyHttpUrl,
    Field,
    SecretStr,
    ValidationError,
    field_validator,
    model_validator,
)
from pydantic_settings import BaseSettings, SettingsConfigDict

from garderobe.domain.identity import IdentityMode

LOCAL_HOSTS = frozenset({"localhost", "127.0.0.1"})
IDENTITY_MODES = {"rk_test_": IdentityMode.TEST, "rk_live_": IdentityMode.LIVE}


class ConfigurationError(RuntimeError):
    """A setting is missing or unusable, so the service must not start."""


@dataclass(frozen=True, slots=True)
class IdentitySettings:
    """Everything that ID checks need, which exists only when every part was given."""

    key: str = field(repr=False)
    webhook_secret: str = field(repr=False)
    return_url: str
    mode: IdentityMode


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_ignore_empty=True, extra="ignore", frozen=True)

    # On Vercel both services share one set of variables, where Next.js needs the public prefix.
    supabase_url: AnyHttpUrl = Field(
        validation_alias=AliasChoices("supabase_url", "next_public_supabase_url")
    )
    supabase_anon_key: SecretStr = Field(
        validation_alias=AliasChoices("supabase_anon_key", "next_public_supabase_anon_key")
    )
    supabase_timeout_seconds: float = Field(default=5.0, gt=0, le=30)
    upstash_redis_rest_url: AnyHttpUrl | None = None
    upstash_redis_rest_token: SecretStr | None = None
    stripe_identity_key: SecretStr | None = None
    stripe_identity_webhook_secret: SecretStr | None = None
    identity_return_url: AnyHttpUrl | None = None
    identity_allow_live: bool = False
    stripe_log: str | None = None
    enable_docs: bool = False
    log_level: str = "INFO"

    @field_validator("supabase_anon_key")
    @classmethod
    def refuse_privileged_key(cls, value: SecretStr) -> SecretStr:
        """Refuse a key that bypasses row level security, whichever format it has."""
        key = value.get_secret_value()
        if key.startswith("sb_secret_") or cls._role_of(key) == "service_role":
            raise ValueError("must be the anon or publishable key, never a service-role key")
        return value

    @model_validator(mode="after")
    def require_both_upstash_settings(self) -> Self:
        if (self.upstash_redis_rest_url is None) != (self.upstash_redis_rest_token is None):
            raise ValueError(
                "UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must be set together"
            )
        return self

    @field_validator("stripe_identity_key")
    @classmethod
    def require_restricted_key(cls, value: SecretStr | None) -> SecretStr | None:
        """Refuse a full secret key, which could also move money."""
        if value and not value.get_secret_value().startswith(tuple(IDENTITY_MODES)):
            raise ValueError("must be a restricted key that starts with rk_test_ or rk_live_")
        return value

    @field_validator("stripe_identity_webhook_secret")
    @classmethod
    def require_signing_secret(cls, value: SecretStr | None) -> SecretStr | None:
        if value and not value.get_secret_value().startswith("whsec_"):
            raise ValueError("must be a signing secret that starts with whsec_")
        return value

    @field_validator("identity_return_url")
    @classmethod
    def require_secure_return(cls, value: AnyHttpUrl | None) -> AnyHttpUrl | None:
        if value and value.scheme != "https" and value.host not in LOCAL_HOSTS:
            raise ValueError("must use https unless it is a local address")
        if value and not (
            (value.path or "").endswith("/account")
            and value.query == "id_check=returned"
            and value.fragment is None
        ):
            raise ValueError("must end in /account?id_check=returned")
        return value

    @model_validator(mode="after")
    def require_whole_identity_setup(self) -> Self:
        parts = (
            self.stripe_identity_key,
            self.stripe_identity_webhook_secret,
            self.identity_return_url,
        )
        if any(parts) and not all(parts):
            raise ValueError(
                "STRIPE_IDENTITY_KEY, STRIPE_IDENTITY_WEBHOOK_SECRET and IDENTITY_RETURN_URL "
                "must be set together"
            )
        identity = self.identity
        if identity and identity.mode is IdentityMode.LIVE and not self.identity_allow_live:
            raise ValueError(
                "STRIPE_IDENTITY_KEY is a live key, so IDENTITY_ALLOW_LIVE must be true"
            )
        if identity and self.stripe_log:
            raise ValueError("STRIPE_LOG must be unset, because it prints personal details")
        return self

    @property
    def identity(self) -> IdentitySettings | None:
        key, secret = self.stripe_identity_key, self.stripe_identity_webhook_secret
        if key is None or secret is None or self.identity_return_url is None:
            return None
        value = key.get_secret_value()
        return IdentitySettings(
            key=value,
            webhook_secret=secret.get_secret_value(),
            return_url=str(self.identity_return_url),
            mode=IDENTITY_MODES[value[:8]],
        )

    @staticmethod
    def _role_of(key: str) -> str | None:
        try:
            role = jwt.decode(key, options={"verify_signature": False}).get("role")
        except jwt.PyJWTError:
            return None
        return role if isinstance(role, str) else None

    @property
    def supabase_base_url(self) -> str:
        return str(self.supabase_url).rstrip("/")

    @classmethod
    def load(cls) -> Settings:
        """Read the environment, naming each bad variable without repeating its value."""
        try:
            return cls()  # type: ignore[call-arg, unused-ignore]
        except ValidationError as error:
            problems = "; ".join(
                f"{'.'.join(str(part) for part in issue['loc']).upper() or 'SETTINGS'}: "
                f"{issue['msg']}"
                for issue in error.errors()
            )
            raise ConfigurationError(f"The backend cannot start. {problems}") from None

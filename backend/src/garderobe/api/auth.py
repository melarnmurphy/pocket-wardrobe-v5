"""Checks who is calling, from the Supabase access token."""

from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from uuid import UUID

import httpx
import jwt

from garderobe.domain.age import BirthDate
from garderobe.domain.errors import UnauthenticatedError, UnavailableError

logger = logging.getLogger(__name__)

ASYMMETRIC_ALGORITHMS = ("ES256", "RS256", "EdDSA")
KEY_LIFETIME_SECONDS = 600
REFRESH_COOLDOWN_SECONDS = 30
CLOCK_LEEWAY_SECONDS = 10


@dataclass(frozen=True, slots=True)
class Caller:
    user_id: UUID
    access_token: str = field(repr=False)
    # The person can edit this, so it may refuse something but must never allow it.
    born: BirthDate | None = field(default=None, repr=False)


class SigningKeys:
    """Caches the project's public signing keys, and fetches them again when one is new."""

    def __init__(
        self, http: httpx.AsyncClient, url: str, clock: Callable[[], float] = time.monotonic
    ) -> None:
        self._http = http
        self._url = url
        self._clock = clock
        self._keys: dict[str, jwt.PyJWK] = {}
        self._fetched_at: float | None = None
        self._lock = asyncio.Lock()

    async def find(self, key_id: str) -> jwt.PyJWK | None:
        if self._needs_fetch(key_id):
            async with self._lock:
                if self._needs_fetch(key_id):
                    await self._fetch()
        return self._keys.get(key_id)

    def _needs_fetch(self, key_id: str) -> bool:
        if self._fetched_at is None:
            return True
        age = self._clock() - self._fetched_at
        # The cooldown stops tokens with invented key names from causing endless fetches.
        lifetime = KEY_LIFETIME_SECONDS if key_id in self._keys else REFRESH_COOLDOWN_SECONDS
        return age > lifetime

    async def _fetch(self) -> None:
        """Keep the previous keys when the fetch fails, so that an outage is survivable."""
        self._fetched_at = self._clock()
        try:
            response = await self._http.get(self._url)
            response.raise_for_status()
            entries = response.json()["keys"]
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            logger.warning("The signing keys could not be fetched.")
            return
        keys: dict[str, jwt.PyJWK] = {}
        for entry in entries:
            try:
                key = jwt.PyJWK(entry)
            except jwt.PyJWTError:
                continue
            if key.key_id and key.algorithm_name in ASYMMETRIC_ALGORITHMS:
                keys[key.key_id] = key
        self._keys = keys


class TokenVerifier:
    """Verifies a token locally when it can, and otherwise asks Supabase Auth."""

    def __init__(
        self, http: httpx.AsyncClient, *, base_url: str, anon_key: str, keys: SigningKeys
    ) -> None:
        self._http = http
        self._issuer = f"{base_url}/auth/v1"
        self._anon_key = anon_key
        self._keys = keys

    async def verify(self, token: str) -> Caller:
        try:
            header = jwt.get_unverified_header(token)
        except jwt.PyJWTError as error:
            raise UnauthenticatedError from error
        key_id = header.get("kid")
        if header.get("alg") in ASYMMETRIC_ALGORITHMS and isinstance(key_id, str):
            key = await self._keys.find(key_id)
            if key is not None:
                return self._verify_locally(token, key)
        return await self._ask_supabase(token)

    def _verify_locally(self, token: str, key: jwt.PyJWK) -> Caller:
        try:
            claims = jwt.decode(
                token,
                key,
                algorithms=[key.algorithm_name],
                audience="authenticated",
                issuer=self._issuer,
                leeway=CLOCK_LEEWAY_SECONDS,
                options={"require": ["exp", "sub", "aud", "iss"]},
            )
        except jwt.PyJWTError as error:
            raise UnauthenticatedError from error
        return self._caller(claims.get("sub"), token, claims.get("user_metadata"))

    async def _ask_supabase(self, token: str) -> Caller:
        """Cover shared-secret projects, and the moments when the keys cannot be fetched."""
        try:
            response = await self._http.get(
                f"{self._issuer}/user",
                headers={"apikey": self._anon_key, "Authorization": f"Bearer {token}"},
            )
        except httpx.HTTPError as error:
            raise UnavailableError from error
        if response.status_code >= 500 or response.status_code == 429:
            raise UnavailableError
        if not response.is_success:
            raise UnauthenticatedError
        try:
            body = response.json()
        except ValueError as error:
            raise UnavailableError from error
        if not isinstance(body, dict):
            raise UnauthenticatedError
        return self._caller(body.get("id"), token, body.get("user_metadata"))

    @staticmethod
    def _caller(subject: object, token: str, metadata: object) -> Caller:
        raw = metadata.get("date_of_birth") if isinstance(metadata, dict) else None
        try:
            return Caller(UUID(str(subject)), token, BirthDate.read(raw))
        except ValueError as error:
            raise UnauthenticatedError from error

"""One signed-in person's connection to Supabase, over the shared HTTP client."""

from __future__ import annotations

import logging
from collections.abc import Mapping
from typing import Any

import httpx
from pydantic import TypeAdapter, ValidationError

from garderobe.domain.errors import (
    ConflictError,
    DomainError,
    ForbiddenError,
    InvalidError,
    NotFoundError,
    UnauthenticatedError,
    UnavailableError,
)

logger = logging.getLogger(__name__)

Json = Any
Params = Mapping[str, str]


def _refusal_for(token: str) -> DomainError | None:
    """Map a message raised by a Postgres function to its general refusal."""
    match token:
        case "not_found":
            return NotFoundError("That could not be found. Refresh the page and try again.")
        case "forbidden":
            return ForbiddenError("You do not have permission to do that.")
        case "conflict":
            return ConflictError("Something has changed. Refresh the page and try again.")
        case "invalid":
            return InvalidError("Some of those details are not valid. Check them and try again.")
        case "removed_after_report":
            return ForbiddenError(
                "This piece was taken down after a report, so it cannot be listed again."
            )
        case _:
            return None


_SQLSTATE_TOKENS = {
    "42501": "forbidden",
    "23505": "conflict",
    "23503": "invalid",
    "23514": "invalid",
    "23502": "invalid",
    "22P02": "invalid",
    "22003": "invalid",
}


class SupabaseSession:
    """Calls PostgREST, RPC and Storage as the person, so row level security applies."""

    def __init__(
        self, http: httpx.AsyncClient, *, base_url: str, anon_key: str, access_token: str
    ) -> None:
        self._http = http
        self._base_url = base_url.rstrip("/")
        self._headers = {"apikey": anon_key, "Authorization": f"Bearer {access_token}"}

    async def select(self, table: str, params: Params) -> Json:
        return await self._request("GET", f"/rest/v1/{table}", params=params)

    async def insert(self, table: str, row: Mapping[str, Json], *, returning: str | None) -> Json:
        prefer = "return=representation" if returning else "return=minimal"
        return await self._request(
            "POST",
            f"/rest/v1/{table}",
            params={"select": returning} if returning else None,
            json=row,
            headers={"Prefer": prefer},
        )

    async def upsert(self, table: str, row: Mapping[str, Json], *, key: str) -> None:
        """Create the row, or change only the named columns when its key already exists."""
        await self._request(
            "POST",
            f"/rest/v1/{table}",
            params={"on_conflict": key},
            json=row,
            headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
        )

    async def update(
        self,
        table: str,
        params: Params,
        changes: Mapping[str, Json],
        *,
        returning: str | None = None,
    ) -> Json:
        """Change the matching rows. Ask for a column to learn which rows those were."""
        prefer = "return=representation" if returning else "return=minimal"
        return await self._request(
            "PATCH",
            f"/rest/v1/{table}",
            params={**params, "select": returning} if returning else params,
            json=changes,
            headers={"Prefer": prefer},
        )

    async def call(
        self,
        function: str,
        arguments: Mapping[str, Json] | None = None,
        *,
        params: Params | None = None,
    ) -> Json:
        """Call a function, where `params` filter the rows that it returns."""
        return await self._request(
            "POST", f"/rest/v1/rpc/{function}", params=params, json=arguments or {}
        )

    async def sign(self, bucket: str, paths: list[str], expires_in: int) -> dict[str, str]:
        """Sign every path in one request and leave out any that Storage refuses."""
        rows = await self._request(
            "POST",
            f"/storage/v1/object/sign/{bucket}",
            json={"expiresIn": expires_in, "paths": paths},
        )
        return {
            row["path"]: f"{self._base_url}/storage/v1{row['signedURL']}"
            for row in rows or []
            if row.get("path") and row.get("signedURL")
        }

    async def _request(
        self,
        method: str,
        path: str,
        *,
        params: Params | None = None,
        json: Json = None,
        headers: Mapping[str, str] | None = None,
    ) -> Json:
        try:
            response = await self._http.request(
                method,
                f"{self._base_url}{path}",
                params=params,
                json=json,
                headers={**self._headers, **(headers or {})},
            )
        except httpx.HTTPError as error:
            logger.warning("Supabase could not be reached: %s", type(error).__name__)
            raise UnavailableError from error
        if response.is_success:
            return response.json() if response.content else None
        raise self._failure(response, path)

    @staticmethod
    def _failure(response: httpx.Response, path: str) -> DomainError:
        """Choose a safe refusal, and keep the database's own wording in the log only."""
        try:
            body = response.json()
        except ValueError:
            body = {}
        details = body if isinstance(body, dict) else {}
        code = str(details.get("code") or "")
        if response.status_code == 401 or code in {"PGRST301", "PGRST303"}:
            return UnauthenticatedError()
        token = str(details.get("message") or "").strip()
        detail = str(details.get("details") or "")
        refusal = (
            _refusal_for(detail)
            or _refusal_for(token)
            or _refusal_for(_SQLSTATE_TOKENS.get(code, ""))
        )
        if refusal:
            return refusal
        logger.error("Supabase refused %s: status=%s code=%s", path, response.status_code, code)
        return UnavailableError()


def parse_rows[T](adapter: TypeAdapter[T], data: Json) -> T:
    """Validate rows at the boundary, so that an unexpected shape never travels inward."""
    try:
        return adapter.validate_python(data)
    except ValidationError as error:
        fields = [".".join(str(part) for part in issue["loc"]) for issue in error.errors()]
        logger.exception("Supabase returned an unexpected shape in %s", fields)
        raise UnavailableError from error

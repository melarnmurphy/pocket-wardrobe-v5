"""A client for a local Supabase stack, which sets up what the API itself cannot."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import urlsplit
from uuid import UUID, uuid4

import httpx
from pydantic import AnyHttpUrl, SecretStr

from garderobe.config import Settings
from garderobe.domain.suburbs import SuburbDirectory

ORIGINALS = "garment-originals"
CUTOUTS = "garment-cutouts"
NORWOOD = "Norwood"


@dataclass(frozen=True, slots=True)
class Person:
    """Someone with an account, a profile and a real access token."""

    id: UUID
    name: str
    token: str = field(repr=False)

    @property
    def headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.token}"}


class LocalStack:
    """Talks to Auth, PostgREST and Storage directly.

    The service-role key stays in this class. It creates accounts and moves time, and the API
    under test never receives it.
    """

    def __init__(self, url: str, anon_key: str, service_key: str) -> None:
        if urlsplit(url).hostname not in {"127.0.0.1", "localhost"}:
            raise RuntimeError("These tests create accounts, so they run on a local stack only.")
        self.url = url
        self.anon_key = anon_key
        self._service_key = service_key
        self._http = httpx.Client(base_url=url, timeout=30)
        self._suburbs = SuburbDirectory.adelaide()

    @classmethod
    def from_environment(cls) -> LocalStack:
        names = ("API_URL", "ANON_KEY", "SERVICE_ROLE_KEY")
        missing = [name for name in names if not os.environ.get(name)]
        if missing:
            raise RuntimeError(f"Set {', '.join(missing)} from `supabase status -o env`.")
        return cls(*(os.environ[name] for name in names))

    @property
    def settings(self) -> Settings:
        return Settings(
            supabase_url=AnyHttpUrl(self.url), supabase_anon_key=SecretStr(self.anon_key)
        )

    def close(self) -> None:
        self._http.close()

    def join(
        self,
        name: str,
        *,
        suburb: str | None = NORWOOD,
        born: str | None = None,
        **profile: Any,
    ) -> Person:
        """Create an account, sign in and save a profile as that person."""
        email, password = f"{name}-{uuid4()}@example.test", str(uuid4())
        account = {
            "email": email,
            "password": password,
            "email_confirm": True,
            "user_metadata": {"date_of_birth": born} if born else {},
        }
        created = self._as_admin("POST", "/auth/v1/admin/users", json=account).json()
        session = self._send(
            "POST",
            "/auth/v1/token",
            self.anon_key,
            params={"grant_type": "password"},
            json={"email": email, "password": password},
        ).json()
        person = Person(UUID(created["id"]), name, session["access_token"])
        row = {"user_id": str(person.id), "local_name": name, "suburb": suburb, **profile}
        self.insert(person, "profiles", row)
        return person

    def insert(self, person: Person, table: str, row: dict[str, Any]) -> None:
        self._as_person(person, "POST", f"/rest/v1/{table}", json=row)

    def delete(self, person: Person, table: str, row_id: UUID) -> None:
        params = {"id": f"eq.{row_id}"}
        self._as_person(person, "DELETE", f"/rest/v1/{table}", params=params)

    def garment(self, owner: Person, **changes: Any) -> UUID:
        garment_id = uuid4()
        row = {
            "id": str(garment_id),
            "user_id": str(owner.id),
            "title": "Wool coat",
            "category": "outerwear",
            "subcategory": "coat",
            "brand": "Country Road",
            "size": "10",
        }
        self.insert(owner, "garments", {**row, **changes})
        return garment_id

    def upload(self, owner: Person, bucket: str, path: str, content: bytes) -> str:
        """Store a photo in the owner's folder and return its path."""
        full_path = f"{owner.id}/{path}"
        self._as_person(
            owner,
            "POST",
            f"/storage/v1/object/{bucket}/{full_path}",
            content=content,
            headers={"Content-Type": "image/jpeg"},
        )
        return full_path

    def storage_status(self, person: Person, bucket: str, path: str) -> int:
        """Return what Storage answers when this person asks for a photo directly."""
        return self._http.get(
            f"/storage/v1/object/authenticated/{bucket}/{path}",
            headers={"apikey": self.anon_key, **person.headers},
        ).status_code

    def listing_row(self, owner: Person, piece_id: UUID, **changes: Any) -> dict[str, Any]:
        suburb = self._suburbs.resolve(str(changes.get("suburb", NORWOOD)))
        if suburb is None:
            raise ValueError("Use a suburb that the directory knows.")
        row = {
            "id": str(uuid4()),
            "piece_id": str(piece_id),
            "seller_id": str(owner.id),
            "status": "live",
            "ask_cents": 5_000,
            "title": "Wool coat",
            "category": "outerwear",
            "suburb": suburb.name,
            "lat": suburb.lat,
            "lng": suburb.lng,
        }
        return {**row, **changes}

    def close_account(self, person: Person) -> None:
        self._as_admin("DELETE", f"/auth/v1/admin/users/{person.id}")

    def admin_call(self, function: str, **arguments: Any) -> Any:
        return self._as_admin("POST", f"/rest/v1/rpc/{function}", json=arguments).json()

    def admin_insert(self, table: str, rows: list[dict[str, Any]]) -> None:
        self._as_admin("POST", f"/rest/v1/{table}", json=rows)

    def admin_update(self, table: str, row_id: str | UUID, **changes: Any) -> None:
        params = {"id": f"eq.{row_id}"}
        self._as_admin("PATCH", f"/rest/v1/{table}", params=params, json=changes)

    def admin_delete(self, table: str, column: str, values: list[str]) -> None:
        for start in range(0, len(values), 100):
            params = {column: f"in.({','.join(values[start : start + 100])})"}
            self._as_admin("DELETE", f"/rest/v1/{table}", params=params)

    def admin_select(self, table: str, columns: str, **filters: str) -> list[dict[str, Any]]:
        params = {"select": columns, **filters}
        rows: list[dict[str, Any]] = self._as_admin(
            "GET", f"/rest/v1/{table}", params=params
        ).json()
        return rows

    def _as_admin(self, method: str, path: str, **request: Any) -> httpx.Response:
        return self._send(method, path, self._service_key, **request)

    def _as_person(self, person: Person, method: str, path: str, **request: Any) -> httpx.Response:
        headers = {**person.headers, **request.pop("headers", {})}
        return self._send(method, path, self.anon_key, headers=headers, **request)

    def _send(self, method: str, path: str, key: str, **request: Any) -> httpx.Response:
        headers = {"apikey": key, "Authorization": f"Bearer {key}", **request.pop("headers", {})}
        response = self._http.request(method, path, headers=headers, **request)
        if response.is_error:
            raise RuntimeError(f"{method} {path} failed: {response.status_code} {response.text}")
        return response

"""The real API in front of a real local Supabase."""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from garderobe.api.app import build_app
from tests.integration.stack import LocalStack, Person

CONFIRMED = {"age_confirmed_at": "2026-01-01T00:00:00+00:00"}


@dataclass(frozen=True, slots=True)
class Api:
    """Calls the API as one person, and fails with the body when the status is unexpected."""

    http: TestClient

    def get(self, person: Person, path: str, **params: Any) -> Any:
        return self._send(person, "GET", path, 200, params=params).json()

    def create(self, person: Person, path: str, body: dict[str, Any]) -> str:
        created: str = self._send(person, "POST", path, 201, json=body).json()["id"]
        return created

    def do(
        self, person: Person, path: str, method: str = "POST", body: dict[str, Any] | None = None
    ) -> None:
        self._send(person, method, path, 204, json=body)

    def put(self, person: Person, path: str, body: dict[str, Any]) -> Any:
        return self._send(person, "PUT", path, 200, json=body).json()

    def post(self, person: Person, path: str, body: dict[str, Any] | None = None) -> Any:
        return self._send(person, "POST", path, 200, json=body).json()

    def refused(
        self,
        person: Person,
        method: str,
        path: str,
        status: int,
        body: dict[str, Any] | None = None,
    ) -> dict[str, str]:
        response = self._send(person, method, path, status, json=body)
        error: dict[str, str] = response.json()["error"]
        return error

    def _send(
        self, person: Person, method: str, path: str, status: int, **request: Any
    ) -> httpx.Response:
        response: httpx.Response = self.http.request(
            method, f"/v1{path}", headers=person.headers, **request
        )
        assert response.status_code == status, f"{method} {path}: {response.text}"
        return response


@dataclass(frozen=True, slots=True)
class People:
    seller: Person
    other_seller: Person
    buyer: Person
    rival: Person


@dataclass(frozen=True, slots=True)
class Market:
    """Shortcuts for the steps that most tests share."""

    api: Api
    stack: LocalStack
    people: People

    def list_piece(self, seller: Person, *, ask: int = 5_000, **changes: Any) -> str:
        body = {
            "garment_id": str(self.stack.garment(seller, wear_count=7)),
            "ask_cents": ask,
            "condition": "good",
        }
        return self.api.create(seller, "/listings", {**body, **changes})

    def start(self, buyer: Person, listing_id: str) -> str:
        body = {"listing_id": listing_id, "message": "Is this still available?"}
        return self.api.create(buyer, "/threads", body)

    def accepted_offer(self, buyer: Person, seller: Person, thread_id: str, cents: int) -> None:
        offer = self.api.create(buyer, f"/threads/{thread_id}/offers", {"offer_cents": cents})
        self.api.do(seller, f"/offers/{offer}/accept")

    def propose(self, person: Person, thread_id: str) -> str:
        return self.api.create(person, f"/threads/{thread_id}/handovers", self.plan())

    @staticmethod
    def plan() -> dict[str, str]:
        at = datetime.now(UTC) + timedelta(hours=2)
        return {
            "place_name": "Norwood library",
            "place_suburb": "Norwood",
            "at": at.isoformat(),
        }

    def listing_status(self, listing_id: str) -> str:
        rows = self.stack.admin_select("local_listings", "status", id=f"eq.{listing_id}")
        status: str = rows[0]["status"]
        return status


@pytest.fixture(scope="session")
def stack() -> Iterator[LocalStack]:
    local = LocalStack.from_environment()
    yield local
    local.close()


@pytest.fixture(scope="session")
def people(stack: LocalStack) -> People:
    """Two sellers who are far apart, and two buyers near the first one."""
    return People(
        seller=stack.join("seller", suburb="Norwood", **CONFIRMED),
        other_seller=stack.join("other-seller", suburb="Glenelg", **CONFIRMED),
        buyer=stack.join("buyer", suburb="Unley", **CONFIRMED),
        rival=stack.join("rival", suburb="Norwood", **CONFIRMED),
    )


@pytest.fixture
def api(stack: LocalStack) -> Iterator[Api]:
    """Start a new API for each test, so that rate limits and cached ages do not carry over."""
    with TestClient(build_app(stack.settings)) as http:
        yield Api(http)


@pytest.fixture
def market(api: Api, stack: LocalStack, people: People) -> Market:
    return Market(api, stack, people)

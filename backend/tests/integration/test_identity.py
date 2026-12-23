"""The optional ID check against a real database, with a stand-in for the provider."""

from collections.abc import Iterator
from dataclasses import dataclass
from datetime import UTC, date, datetime
from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from garderobe.api.app import build_app
from garderobe.api.container import Container
from garderobe.domain.age import BirthDate, adelaide_date
from garderobe.domain.identity import CONSENT_VERSION, FailureReason, IdentityMode, SessionState
from tests.integration.conftest import CONFIRMED, Api
from tests.integration.stack import LocalStack, Person
from tests.memory import FakeIdentityProvider

pytestmark = pytest.mark.integration

ADULT = BirthDate(date(1990, 1, 1))


@dataclass
class Desk:
    """Plays the part of Next.js: it asks for a decision, stores it and then asks to redact."""

    api: Api
    stack: LocalStack
    provider: FakeIdentityProvider

    def start(self, person: Person) -> str:
        self.api.post(person, "/identity/checks", {"consent_version": CONSENT_VERSION})
        reference: str = self.row(person)["provider_reference"]
        return reference

    def deliver(self, reference: str) -> bool | None:
        """Return whether the outcome was stored, or nothing when there was no decision."""
        decision = self._send("events", reference).json()["decision"]
        if decision is None:
            return None
        stored: bool = self.stack.admin_call(
            "record_identity_check", **{f"p_{name}": value for name, value in decision.items()}
        )
        self._send("events/redact", reference)
        return stored

    def status(self, person: Person) -> tuple[str, str | None]:
        check = self.api.get(person, "/identity/check")
        return check["status"], check["failure_reason"]

    def row(self, person: Person) -> dict[str, Any]:
        [row] = self.stack.admin_select("identity_checks", "*", user_id=f"eq.{person.id}")
        return row

    def _send(self, path: str, reference: str) -> Any:
        response = self.api.http.post(
            f"/v1/identity/{path}", content=reference, headers={"Stripe-Signature": "good"}
        )
        assert response.is_success, response.text
        return response


@pytest.fixture
def desk(stack: LocalStack) -> Iterator[Desk]:
    provider = FakeIdentityProvider()
    app = build_app(stack.settings, Container(stack.settings, identity=provider))
    with TestClient(app) as client:
        yield Desk(Api(client), stack, provider)


@pytest.fixture
def person(stack: LocalStack) -> Person:
    return stack.join(f"checked-{uuid4().hex[:6]}", **CONFIRMED)


def test_a_pass_shows_a_badge_to_a_buyer_in_the_same_mode_only(
    desk: Desk, person: Person, stack: LocalStack, api: Api
) -> None:
    buyer = stack.join("badge-buyer", **CONFIRMED)
    body = {"garment_id": str(stack.garment(person)), "ask_cents": 5_000, "condition": "good"}
    listing = desk.api.create(person, "/listings", body)
    thread = desk.api.create(buyer, "/threads", {"listing_id": listing, "message": "Hello"})

    reference = desk.start(person)
    assert desk.status(person) == ("pending", None)
    desk.provider.finish(reference, SessionState.VERIFIED, born=ADULT)
    assert desk.deliver(reference) is True
    assert desk.provider.redacted == [reference]

    today = adelaide_date(datetime.now(UTC)).isoformat()
    check = desk.api.get(person, "/identity/check")
    assert (check["status"], check["checked_on"], check["mode"]) == ("verified", today, "test")
    assert desk.api.get(buyer, f"/listings/{listing}")["seller"]["id_checked_on"] == today
    counterpart = desk.api.get(buyer, f"/threads/{thread}")["counterpart"]
    assert (counterpart["id_checked_on"], counterpart["id_check_mode"]) == (today, "test")
    assert desk.api.get(person, f"/threads/{thread}")["counterpart"]["id_checked_on"] is None
    refusal = desk.api.refused(
        person, "POST", "/identity/checks", 409, {"consent_version": CONSENT_VERSION}
    )
    assert "already" in refusal["message"]

    # The ordinary app has no provider, and a live service has another mode.
    assert api.get(person, "/identity/check")["available"] is False
    assert api.get(buyer, f"/listings/{listing}")["seller"]["id_checked_on"] is None
    desk.provider.mode = IdentityMode.LIVE
    live = build_app(stack.settings, Container(stack.settings, identity=desk.provider))
    with TestClient(live) as client:
        assert Api(client).get(buyer, f"/listings/{listing}")["seller"]["id_checked_on"] is None
        assert Api(client).get(person, "/identity/check")["status"] == "none"


def test_a_failure_can_be_retried_with_a_new_session(desk: Desk, person: Person) -> None:
    first = desk.start(person)
    assert desk.deliver(first) is None
    desk.provider.finish(first, SessionState.FAILED, failure=FailureReason.DOCUMENT_EXPIRED)
    assert desk.deliver(first) is True
    assert desk.status(person) == ("failed", "document_expired")

    second = desk.start(person)
    assert second != first
    desk.provider.finish(second, SessionState.VERIFIED, born=BirthDate(date(2015, 1, 1)))
    assert desk.deliver(second) is True
    assert desk.status(person) == ("failed", "under_18")

    third = desk.start(person)
    desk.provider.finish(third, SessionState.VERIFIED)
    assert desk.deliver(third) is True
    assert desk.status(person) == ("failed", "other")
    assert desk.provider.redacted == [first, second, third]


def test_a_repeated_message_changes_nothing(desk: Desk, person: Person) -> None:
    reference = desk.start(person)
    desk.provider.finish(reference, SessionState.VERIFIED, born=ADULT)
    assert desk.deliver(reference) is True
    stored = desk.row(person)
    assert desk.deliver(reference) is None
    assert desk.row(person) == stored

    # The outcome was stored, and then the redaction failed, so Stripe delivers again.
    desk.provider.finish(reference, SessionState.VERIFIED, born=ADULT)
    assert desk.deliver(reference) is False
    assert desk.row(person) == stored
    assert desk.provider.redacted == [reference, reference]


def test_a_late_message_about_an_old_session_does_not_undo_a_pass(
    desk: Desk, person: Person
) -> None:
    old = desk.start(person)
    desk.provider.finish(old, SessionState.FAILED, failure=FailureReason.DECLINED)
    current = desk.start(person)
    assert current != old
    desk.provider.finish(current, SessionState.VERIFIED, born=ADULT)
    assert desk.deliver(current) is True
    assert desk.deliver(old) is False
    assert desk.status(person) == ("verified", None)
    assert desk.provider.redacted == [current, old]


def test_a_check_is_removed_before_it_is_submitted_or_after_its_result(
    desk: Desk, person: Person
) -> None:
    unused = desk.start(person)
    desk.api.do(person, "/identity/check", "DELETE")
    assert desk.status(person) == ("none", None)
    assert desk.provider.redacted == [unused]

    again = desk.start(person)
    desk.provider.finish(again, SessionState.PROCESSING)
    refusal = desk.api.refused(person, "DELETE", "/identity/check", 409)
    assert "once the result is in" in refusal["message"]
    desk.provider.finish(again, SessionState.VERIFIED, born=ADULT)
    assert desk.deliver(again) is True
    desk.api.do(person, "/identity/check", "DELETE")
    assert desk.status(person) == ("none", None)


def test_an_under_18_result_stops_trading_until_a_later_pass(
    desk: Desk, person: Person, stack: LocalStack
) -> None:
    def new_piece() -> dict[str, Any]:
        return {"garment_id": str(stack.garment(person)), "ask_cents": 5_000, "condition": "good"}

    listing = desk.api.create(person, "/listings", new_piece())
    young = desk.start(person)
    desk.provider.finish(young, SessionState.VERIFIED, born=BirthDate(date(2015, 1, 1)))
    assert desk.deliver(young) is True

    def blocked() -> str:
        return desk.api.refused(person, "POST", "/listings", 403, new_piece())["code"]

    assert blocked() == "age_restricted"
    refusal = desk.api.refused(person, "DELETE", "/identity/check", 409)
    assert "18 or over" in refusal["message"]
    desk.api.do(person, f"/listings/{listing}/withdraw")

    # Another attempt that fails for a different reason does not lift the restriction.
    other = desk.start(person)
    assert blocked() == "age_restricted"
    desk.provider.finish(other, SessionState.FAILED, failure=FailureReason.DECLINED)
    assert desk.deliver(other) is True
    assert blocked() == "age_restricted"
    desk.api.refused(person, "DELETE", "/identity/check", 409)

    passed = desk.start(person)
    desk.provider.finish(passed, SessionState.VERIFIED, born=ADULT)
    assert desk.deliver(passed) is True
    desk.api.create(person, "/listings", new_piece())
    desk.api.do(person, "/identity/check", "DELETE")


def test_a_closed_account_is_still_redacted(desk: Desk, person: Person) -> None:
    reference = desk.start(person)
    desk.stack.close_account(person)
    desk.provider.finish(reference, SessionState.VERIFIED, born=ADULT)
    assert desk.deliver(reference) is False
    assert desk.provider.redacted == [reference]


def test_someone_who_has_not_confirmed_their_age_cannot_start(
    desk: Desk, stack: LocalStack
) -> None:
    unsure = stack.join("unsure")
    body = {"consent_version": CONSENT_VERSION}
    refusal = desk.api.refused(unsure, "POST", "/identity/checks", 403, body)
    assert refusal["code"] == "age_check_required"
    assert desk.provider.sessions == {}

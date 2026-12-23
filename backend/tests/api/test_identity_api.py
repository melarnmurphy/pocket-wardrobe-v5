"""The ID check over HTTP, with the real Stripe adapter in front of a stand-in for Stripe."""

import logging
from collections.abc import Iterator
from datetime import date
from typing import Any
from uuid import UUID

import httpx
import pytest
from fastapi.testclient import TestClient

from garderobe.api.app import build_app
from garderobe.api.auth import Caller
from garderobe.api.container import Container, Services
from garderobe.domain.identity import CONSENT_VERSION, IdentityMode
from garderobe.domain.people import IdentityBadge
from tests.api.test_api import AuthServer, as_user, assert_error, settings
from tests.builders import BUYER, LISTING, SELLER
from tests.memory import World
from tests.stripe_server import (
    ADULT,
    PAGE,
    PRIVATE,
    REFERENCE,
    StripeServer,
    a_provider,
    a_session,
    an_event,
    failed,
    signed,
    verified,
)

EVENTS = "/v1/identity/events"


class StripeContainer(Container):
    """The real container and adapter, apart from the network and the database."""

    def __init__(self, world: World, server: StripeServer) -> None:
        provider = a_provider(server)
        super().__init__(
            settings(), transport=httpx.MockTransport(AuthServer().answer), identity=provider
        )
        world.provider = provider
        self._world = world

    def services_for(self, caller: Caller) -> Services:
        return self._world.as_user(caller.user_id)


@pytest.fixture
def stripe_server() -> StripeServer:
    return StripeServer()


@pytest.fixture
def client(world: World, stripe_server: StripeServer) -> Iterator[TestClient]:
    app = build_app(settings(), StripeContainer(world, stripe_server))
    with TestClient(app, raise_server_exceptions=False) as test_client:
        yield test_client


def deliver(client: TestClient, payload: bytes, path: str = EVENTS) -> httpx.Response:
    headers = {"Stripe-Signature": signed(payload)}
    response: httpx.Response = client.post(path, content=payload, headers=headers)
    return response


def test_a_person_starts_a_check_and_sees_it_pending(client: TestClient) -> None:
    me = as_user(BUYER)
    nothing = {"available": True, "status": "none", "failure_reason": None, "checked_on": None}
    assert client.get("/v1/identity/check", headers=me).json() == {**nothing, "mode": "test"}
    started = client.post(
        "/v1/identity/checks", headers=me, json={"consent_version": CONSENT_VERSION}
    )
    assert (started.status_code, started.json()) == (200, {"url": PAGE})
    assert client.get("/v1/identity/check", headers=me).json()["status"] == "pending"


def test_a_person_removes_a_check(
    client: TestClient, stripe_server: StripeServer, world: World
) -> None:
    me = as_user(BUYER)
    client.post("/v1/identity/checks", headers=me, json={"consent_version": CONSENT_VERSION})
    stripe_server.error = (500, {"message": "busy"})
    assert_error(client.delete("/v1/identity/check", headers=me), 503, "unavailable")
    assert BUYER in world.checks
    stripe_server.error = None
    assert client.delete("/v1/identity/check", headers=me).status_code == 204
    assert stripe_server.redacted == 1
    assert client.get("/v1/identity/check", headers=me).json()["status"] == "none"
    assert_error(client.delete("/v1/identity/check"), 401, "unauthenticated")


def test_starting_is_limited_and_checks_its_input(client: TestClient) -> None:
    me = as_user(BUYER)
    for body in ({}, {"consent_version": "a b"}, {"consent_version": CONSENT_VERSION, "url": "x"}):
        refused = client.post("/v1/identity/checks", headers=me, json=body)
        assert_error(refused, 422, "invalid")
    assert_error(
        client.post("/v1/identity/checks", json={"consent_version": CONSENT_VERSION}),
        401,
        "unauthenticated",
    )
    refused = client.post(
        "/v1/identity/checks", headers=me, json={"consent_version": CONSENT_VERSION}
    )
    assert_error(refused, 429, "rate_limited")


@pytest.mark.parametrize(
    ("session", "status", "reason"),
    [
        (verified(ADULT), "verified", None),
        (verified(), "failed", "other"),
        (verified({"day": 1, "month": 1, "year": date.today().year - 10}), "failed", "under_18"),  # noqa: DTZ011
        (failed("consent_declined"), "failed", "declined"),
        (failed("document_expired"), "failed", "document_expired"),
    ],
)
def test_an_event_returns_a_decision(
    client: TestClient,
    stripe_server: StripeServer,
    session: dict[str, object],
    status: str,
    reason: str | None,
) -> None:
    stripe_server.session = session
    # The message says verified each time, and the session at Stripe decides.
    response = deliver(client, an_event("verified"))
    assert response.status_code == 200
    assert response.json() == {
        "decision": {
            "user_id": str(BUYER),
            "reference": REFERENCE,
            "mode": "test",
            "status": status,
            "failure_reason": reason,
        }
    }
    assert stripe_server.redacted == 0
    assert deliver(client, an_event(), f"{EVENTS}/redact").status_code == 204
    assert deliver(client, an_event(), f"{EVENTS}/redact").status_code == 204
    assert stripe_server.redacted == 1
    assert deliver(client, an_event()).json() == {"decision": None}


@pytest.mark.parametrize(
    ("payload", "session"),
    [
        (an_event("requires_input"), a_session()),
        (an_event("processing"), a_session(status="processing")),
        (an_event("canceled"), a_session(status="canceled")),
        (an_event("redacted"), verified(redaction={"status": "redacted"})),
        (an_event("verified", livemode=True), verified(ADULT, livemode=True)),
        (an_event("verified"), verified(ADULT, livemode=True)),
        (an_event("verified"), verified(ADULT, client_reference_id="not-ours")),
    ],
)
def test_an_event_that_needs_no_action(
    client: TestClient, stripe_server: StripeServer, payload: bytes, session: dict[str, object]
) -> None:
    stripe_server.session = session
    assert deliver(client, payload).json() == {"decision": None}
    assert deliver(client, payload, f"{EVENTS}/redact").status_code == 204
    assert stripe_server.redacted == 0


@pytest.mark.parametrize("path", [EVENTS, f"{EVENTS}/redact"])
def test_a_message_must_be_signed_and_small(
    client: TestClient, stripe_server: StripeServer, path: str
) -> None:
    unsigned = client.post(path, content=an_event())
    assert_error(unsigned, 401, "unauthenticated")
    altered = client.post(
        path, content=an_event() + b" ", headers={"Stripe-Signature": signed(an_event())}
    )
    assert_error(altered, 401, "unauthenticated")
    assert_error(deliver(client, b" " * 65_537, path), 422, "invalid")
    assert stripe_server.requests == []


@pytest.mark.parametrize("path", [EVENTS, f"{EVENTS}/redact"])
def test_a_failure_at_stripe_asks_for_another_delivery(
    client: TestClient, stripe_server: StripeServer, path: str
) -> None:
    stripe_server.error = (403, {"message": "The key unmistakable cannot read this."})
    message = assert_error(deliver(client, an_event(), path), 503, "unavailable")
    assert "unmistakable" not in message


def test_no_private_detail_reaches_a_log_or_an_error(
    client: TestClient,
    stripe_server: StripeServer,
    caplog: pytest.LogCaptureFixture,
    capfd: pytest.CaptureFixture[str],
) -> None:
    caplog.set_level(logging.DEBUG)
    me = as_user(BUYER)
    responses = [
        client.post("/v1/identity/checks", headers=me, json={"consent_version": CONSENT_VERSION}),
        client.post("/v1/identity/checks", headers=me, json={"consent_version": CONSENT_VERSION}),
    ]
    stripe_server.session = verified(ADULT)
    events = [deliver(client, an_event()), client.post(EVENTS, content=an_event())]
    stripe_server.error = (400, {"message": "Wilhelmina, born 1987, used rk_test_unmistakablekey"})
    events += [deliver(client, an_event()), deliver(client, an_event(), f"{EVENTS}/redact")]
    assert [response.status_code for response in [*responses, *events]] == [
        200,
        200,
        200,
        401,
        503,
        503,
    ]
    printed = capfd.readouterr()
    everything = "\n".join(
        [caplog.text, printed.out, printed.err, *(response.text for response in events)]
    )
    assert "Stripe Identity refused" in everything
    for word in PRIVATE:
        assert word not in everything


def test_the_badge_follows_a_person_into_listings_and_threads(
    client: TestClient, world: World
) -> None:
    def seller() -> Any:
        return client.get(f"/v1/listings/{LISTING}", headers=as_user(BUYER)).json()["seller"]

    def person(viewer: UUID) -> Any:
        thread = next(iter(world.threads))
        return client.get(f"/v1/threads/{thread}", headers=as_user(viewer)).json()["counterpart"]

    body = {"listing_id": str(LISTING), "message": "Hello"}
    assert client.post("/v1/threads", headers=as_user(BUYER), json=body).status_code == 201
    assert seller()["id_checked_on"] is None
    assert seller()["id_check_mode"] is None
    world.badges[SELLER] = IdentityBadge(IdentityMode.TEST, date(2026, 12, 1))
    assert seller()["id_check_mode"] == person(BUYER)["id_check_mode"] == "test"
    assert person(SELLER)["id_check_mode"] is None
    assert seller()["id_checked_on"] == "2026-12-01"
    assert person(BUYER)["id_checked_on"] == "2026-12-01"
    assert person(SELLER)["id_checked_on"] is None

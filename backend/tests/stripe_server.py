"""Stands in for Stripe, with answers in the shape of its API and messages that it would sign."""

from __future__ import annotations

import json
import time
from collections.abc import Mapping
from typing import Any
from urllib.parse import parse_qs, urlsplit

import stripe

from garderobe.domain.identity import IdentityMode
from garderobe.providers.stripe_identity import StripeIdentityProvider
from tests.builders import BUYER

API_KEY = "rk_test_unmistakablekey"
SECRET = "whsec_unmistakablesecret"
RETURN_URL = "https://garderobe.test/account?id_check=returned"
REFERENCE = "vs_1Example"
PAGE = "https://verify.stripe.test/start/unmistakableaddress"

# Each of these must never leave the provider class.
PRIVATE = ("unmistakable", "Wilhelmina", "Featherstone", "1987", "DL998877")


def a_session(**changes: Any) -> dict[str, Any]:
    session = {
        "id": REFERENCE,
        "object": "identity.verification_session",
        "client_reference_id": str(BUYER),
        "client_secret": "vs_secret_unmistakable",
        "created": 1_798_000_000,
        "last_error": None,
        "last_verification_report": None,
        "livemode": False,
        "metadata": {},
        "options": {"document": {"require_matching_selfie": True, "require_live_capture": True}},
        "redaction": None,
        "status": "requires_input",
        "type": "document",
        "url": PAGE,
    }
    return {**session, **changes}


def verified(dob: Mapping[str, int] | None = None, **changes: Any) -> dict[str, Any]:
    """Include the name as Stripe does, so that the tests can prove it goes no further."""
    outputs = {
        "first_name": "Wilhelmina",
        "last_name": "Featherstone",
        "id_number": "DL998877",
        **({"dob": dob} if dob else {}),
    }
    return a_session(status="verified", url=None, verified_outputs=outputs, **changes)


def failed(code: str) -> dict[str, Any]:
    reason = "Wilhelmina Featherstone could not be checked."
    return a_session(last_error={"code": code, "reason": reason})


ADULT = {"day": 1, "month": 2, "year": 1987}


class StripeServer(stripe.HTTPClient):
    """Answers each request with the current session, and records what it was asked."""

    name = "test"

    def __init__(self, session: dict[str, Any] | None = None) -> None:
        super().__init__()
        self.session = session or a_session()
        self.error: tuple[int, dict[str, Any]] | None = None
        self.requests: list[tuple[str, str, dict[str, list[str]], Mapping[str, str]]] = []
        self.redacted = 0
        self.closed = False

    async def request_async(
        self, method: str, url: str, headers: Mapping[str, str], post_data: Any = None
    ) -> tuple[bytes, int, Mapping[str, str]]:
        address = urlsplit(url)
        raw = post_data.decode() if isinstance(post_data, bytes) else (post_data or address.query)
        self.requests.append((method, address.path, parse_qs(raw), headers))
        if self.error:
            status, body = self.error
            return json.dumps({"error": body}).encode(), status, {}
        if address.path.endswith("/redact"):
            self.redacted += 1
            self.session = {**self.session, "redaction": {"status": "processing"}}
        return json.dumps(self.session).encode(), 200, {}

    async def close_async(self) -> None:
        self.closed = True

    async def sleep_async(self, secs: float) -> None:
        """Retry at once, because nothing is really busy."""


def a_provider(
    server: StripeServer, mode: IdentityMode = IdentityMode.TEST
) -> StripeIdentityProvider:
    return StripeIdentityProvider(
        api_key=API_KEY,
        webhook_secret=SECRET,
        return_url=RETURN_URL,
        mode=mode,
        http_client=server,
    )


def an_event(kind: str = "verified", *, livemode: bool = False, **changes: Any) -> bytes:
    event = {
        "id": "evt_1",
        "object": "event",
        "type": f"identity.verification_session.{kind}",
        "livemode": livemode,
        "data": {"object": a_session(livemode=livemode)},
    }
    return json.dumps({**event, **changes}).encode()


def signed(payload: bytes, *, secret: str = SECRET, age_seconds: int = 0) -> str:
    return stripe.WebhookSignature.generate_signature_header(  # type: ignore[no-untyped-call, no-any-return, unused-ignore]
        payload.decode(), secret, int(time.time()) - age_seconds
    )

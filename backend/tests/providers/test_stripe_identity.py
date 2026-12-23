"""The Stripe adapter, with signed messages and answers in Stripe's shape."""

from datetime import date
from typing import Any

import pytest
import stripe

from garderobe.domain.age import BirthDate
from garderobe.domain.errors import UnauthenticatedError, UnavailableError
from garderobe.domain.identity import FailureReason, IdentityMode, SessionState
from garderobe.providers.stripe_identity import API_VERSION
from tests.builders import BUYER
from tests.stripe_server import (
    ADULT,
    API_KEY,
    PAGE,
    PRIVATE,
    REFERENCE,
    RETURN_URL,
    StripeServer,
    a_provider,
    a_session,
    an_event,
    failed,
    signed,
    verified,
)


async def test_a_new_session_asks_for_an_id_with_a_selfie_and_shares_nothing_else() -> None:
    server = StripeServer()
    session = await a_provider(server).create(BUYER, idempotency_key="attempt-1")
    assert (session.reference, session.url, session.state) == (REFERENCE, PAGE, SessionState.OPEN)
    [(method, path, sent, headers)] = server.requests
    assert (method, path) == ("post", "/v1/identity/verification_sessions")
    assert sent == {
        "type": ["document"],
        "client_reference_id": [str(BUYER)],
        "return_url": [RETURN_URL],
        "options[document][allowed_types][0]": ["driving_license"],
        "options[document][allowed_types][1]": ["passport"],
        "options[document][allowed_types][2]": ["id_card"],
        "options[document][require_live_capture]": ["true"],
        "options[document][require_matching_selfie]": ["true"],
    }
    assert headers["Idempotency-Key"] == "attempt-1"
    assert headers["Stripe-Version"] == API_VERSION
    assert headers["Authorization"] == f"Bearer {API_KEY}"
    assert stripe.api_key is None


async def test_the_birth_date_is_requested_only_for_a_result() -> None:
    server = StripeServer(verified(ADULT))
    provider = a_provider(server)
    session = await provider.result(REFERENCE)
    assert session.born == BirthDate(date(1987, 2, 1))
    assert session.selfie_required
    assert session.person_id == BUYER
    server.session = verified()
    found = await provider.find(REFERENCE)
    assert found is not None
    assert found.born is None
    assert [sent for _, _, sent, _ in server.requests] == [
        {"expand[0]": ["verified_outputs.dob"]},
        {},
    ]


@pytest.mark.parametrize(
    ("answer", "state"),
    [
        (a_session(), SessionState.OPEN),
        (a_session(status="processing"), SessionState.PROCESSING),
        (a_session(status="canceled"), SessionState.CLOSED),
        (a_session(status="something_new"), SessionState.PROCESSING),
        (verified(ADULT), SessionState.VERIFIED),
        (verified(ADULT, redaction={"status": "validated"}), SessionState.VERIFIED),
        (verified(ADULT, redaction={"status": "processing"}), SessionState.ERASED),
        (verified(redaction={"status": "redacted"}), SessionState.ERASED),
    ],
)
async def test_each_status_has_a_state(answer: dict[str, Any], state: SessionState) -> None:
    session = await a_provider(StripeServer(answer)).result(REFERENCE)
    assert (session.state, session.failure) == (state, None)


@pytest.mark.parametrize(
    ("code", "reason"),
    [
        ("abandoned", FailureReason.OTHER),
        ("consent_declined", FailureReason.DECLINED),
        ("country_not_supported", FailureReason.DOCUMENT_UNSUPPORTED),
        ("device_not_supported", FailureReason.OTHER),
        ("document_expired", FailureReason.DOCUMENT_EXPIRED),
        ("document_type_not_supported", FailureReason.DOCUMENT_UNSUPPORTED),
        ("document_unverified_other", FailureReason.DOCUMENT_UNREADABLE),
        ("selfie_document_missing_photo", FailureReason.DOCUMENT_UNSUPPORTED),
        ("selfie_face_mismatch", FailureReason.SELFIE_MISMATCH),
        ("selfie_manipulated", FailureReason.SELFIE_MISMATCH),
        ("selfie_unverified_other", FailureReason.SELFIE_MISMATCH),
        ("under_supported_age", FailureReason.UNDER_18),
        ("a_new_code", FailureReason.OTHER),
    ],
)
async def test_each_error_has_a_reason(code: str, reason: FailureReason) -> None:
    session = await a_provider(StripeServer(failed(code))).result(REFERENCE)
    assert (session.state, session.failure) == (SessionState.FAILED, reason)


@pytest.mark.parametrize("dob", [None, {"day": 31, "month": 2, "year": 1987}, {"year": 1987}])
async def test_an_unreadable_birth_date_is_missing(dob: dict[str, int] | None) -> None:
    session = await a_provider(StripeServer(verified(dob))).result(REFERENCE)
    assert session.born is None


@pytest.mark.parametrize("person", [None, "", "someone-else"])
async def test_a_session_from_elsewhere_names_nobody(person: str | None) -> None:
    answer = a_session(client_reference_id=person)
    assert (await a_provider(StripeServer(answer)).result(REFERENCE)).person_id is None


@pytest.mark.parametrize(
    ("payload", "matters"),
    [
        (an_event("verified"), True),
        (an_event("requires_input"), True),
        (an_event("created"), False),
        (an_event("processing"), False),
        (an_event("canceled"), False),
        (an_event("redacted"), False),
        (an_event("verified", livemode=True), False),
        (an_event(type="checkout.session.completed"), False),
    ],
)
def test_only_finished_events_in_this_mode_matter(payload: bytes, matters: bool) -> None:
    reference = a_provider(StripeServer()).read_event(payload, signed(payload))
    assert reference == (REFERENCE if matters else None)


def test_the_mode_of_the_service_decides_which_events_count() -> None:
    payload = an_event(livemode=True)
    provider = a_provider(StripeServer(), IdentityMode.LIVE)
    assert provider.read_event(payload, signed(payload)) == REFERENCE


@pytest.mark.parametrize(
    ("payload", "signature"),
    [
        (an_event(), ""),
        (an_event(), "nonsense"),
        (an_event(), signed(an_event("requires_input"))),
        (an_event(), signed(an_event(), secret="whsec_other")),
        (an_event(), signed(an_event(), age_seconds=600)),
        (b"not json", signed(b"not json")),
        (b"\xff\xfe", "t=1,v1=0"),
    ],
)
def test_an_unverified_message_is_refused(payload: bytes, signature: str) -> None:
    with pytest.raises(UnauthenticatedError) as caught:
        a_provider(StripeServer()).read_event(payload, signature)
    assert caught.value.__suppress_context__


async def test_a_missing_session_is_nothing_and_other_failures_are_temporary(
    caplog: pytest.LogCaptureFixture,
) -> None:
    server = StripeServer()
    provider = a_provider(server)
    server.error = (404, {"code": "resource_missing", "type": "invalid_request_error"})
    assert await provider.find(REFERENCE) is None

    private = f"No such key {API_KEY} for Wilhelmina Featherstone"
    for status, kind in ((400, "invalid_request_error"), (403, ""), (500, "api_error")):
        server.error = (status, {"message": private, "type": kind})
        for call in (
            provider.find(REFERENCE),
            provider.result(REFERENCE),
            provider.redact(REFERENCE),
            provider.create(BUYER, idempotency_key="k"),
        ):
            with pytest.raises(UnavailableError) as caught:
                await call
            assert caught.value.__suppress_context__
            assert not any(word in caught.value.message for word in PRIVATE)
    ours = [line for line in caplog.records if line.name.startswith("garderobe")]
    assert ours
    assert not any(word in line.getMessage() for line in ours for word in PRIVATE)


async def test_closing_releases_the_connection() -> None:
    server = StripeServer()
    await a_provider(server).close()
    assert server.closed


def test_the_pinned_version_matches_the_installed_package() -> None:
    """Stripe's types describe one API version, so an upgrade should change both together."""
    assert stripe.api_version == API_VERSION

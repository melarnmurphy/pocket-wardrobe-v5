"""Starting an ID check and acting on its messages, with a provider that is not Stripe."""

from dataclasses import replace
from datetime import date
from pathlib import Path

import pytest

from garderobe.domain.age import AgeAnswer, BirthDate
from garderobe.domain.errors import (
    AgeCheckRequiredError,
    ConflictError,
    InvalidError,
    UnauthenticatedError,
    UnavailableError,
)
from garderobe.domain.identity import (
    CONSENT_VERSION,
    CheckStatus,
    FailureReason,
    IdentityMode,
    SessionState,
)
from garderobe.domain.people import LocalProfile
from garderobe.services.identity import ATTEMPT_WINDOW_SECONDS, IdentityEventService
from tests.builders import BUYER, NOW, SELLER
from tests.memory import FakeIdentityProvider, World

ADULT = BirthDate(date(1990, 1, 1))


@pytest.fixture
def provider(world: World) -> FakeIdentityProvider:
    fake = FakeIdentityProvider()
    world.provider = fake
    return fake


def events(provider: FakeIdentityProvider | None) -> IdentityEventService:
    return IdentityEventService(provider=provider, clock=lambda: NOW)


async def start(world: World) -> str:
    """Start a check for the buyer and return the stored reference."""
    await world.as_user(BUYER).identity.start(BUYER, CONSENT_VERSION)
    return world.checks[BUYER].reference


async def test_without_a_provider_nothing_is_available(world: World) -> None:
    summary = await world.as_user(BUYER).identity.summary(BUYER)
    assert (summary.available, summary.status, summary.mode) == (False, CheckStatus.NONE, None)
    with pytest.raises(UnavailableError):
        await world.as_user(BUYER).identity.start(BUYER, CONSENT_VERSION)
    with pytest.raises(UnavailableError):
        await events(None).decide(b"vs_1", "good")
    with pytest.raises(UnavailableError):
        await events(None).redact(b"vs_1", "good")


async def test_starting_needs_the_age_confirmation(
    world: World, provider: FakeIdentityProvider
) -> None:
    world.profiles[BUYER] = LocalProfile(BUYER, None, AgeAnswer.UNANSWERED)
    with pytest.raises(AgeCheckRequiredError):
        await start(world)
    assert provider.sessions == {}


async def test_reopening_a_pending_check_gives_a_fresh_address(
    world: World, provider: FakeIdentityProvider
) -> None:
    identity = world.as_user(BUYER).identity
    first, second = (
        await identity.start(BUYER, CONSENT_VERSION),
        await identity.start(BUYER, CONSENT_VERSION),
    )
    assert first != second
    assert len(provider.sessions) == 1
    assert (await identity.summary(BUYER)).status is CheckStatus.PENDING


async def test_a_double_click_shares_a_session_and_a_later_retry_does_not(
    world: World, provider: FakeIdentityProvider
) -> None:
    first = await start(world)
    world.checks.clear()
    assert await start(world) == first
    world.checks.clear()
    world.pass_time(seconds=ATTEMPT_WINDOW_SECONDS)
    assert await start(world) != first


async def test_new_consent_wording_needs_a_new_session(
    world: World, provider: FakeIdentityProvider
) -> None:
    first = await start(world)
    world.checks[BUYER] = replace(world.checks[BUYER], consent_version="2026-12-23.1")
    assert await start(world) != first
    assert world.checks[BUYER].consent_version == CONSENT_VERSION


async def test_only_the_current_consent_wording_is_accepted(
    world: World, provider: FakeIdentityProvider
) -> None:
    with pytest.raises(InvalidError, match="Reload the page"):
        await world.as_user(BUYER).identity.start(BUYER, "2026-12-23.1")
    assert provider.sessions == {}


def test_the_screen_and_the_service_name_the_same_wording() -> None:
    screen = Path(__file__).parents[3] / "components/garderobe/identity/consent.ts"
    assert f'ID_CHECK_CONSENT_VERSION = "{CONSENT_VERSION}";' in screen.read_text()


@pytest.mark.parametrize("state", [SessionState.CLOSED, SessionState.FAILED, SessionState.ERASED])
async def test_a_dead_pending_session_is_replaced(
    world: World, provider: FakeIdentityProvider, state: SessionState
) -> None:
    first = await start(world)
    provider.finish(first, state)
    assert await start(world) != first


@pytest.mark.parametrize("state", [SessionState.PROCESSING, SessionState.VERIFIED])
async def test_a_check_that_awaits_its_outcome_cannot_be_restarted(
    world: World, provider: FakeIdentityProvider, state: SessionState
) -> None:
    provider.finish(await start(world), state)
    with pytest.raises(ConflictError, match="still being processed"):
        await start(world)


async def test_a_borrowed_reference_never_opens_another_persons_session(
    world: World, provider: FakeIdentityProvider
) -> None:
    theirs = await provider.create(SELLER, idempotency_key="theirs")
    await start(world)
    world.checks[BUYER] = replace(world.checks[BUYER], reference=theirs.reference)
    assert await start(world) != theirs.reference
    world.checks[BUYER] = replace(world.checks[BUYER], reference="vs_unknown")
    assert await start(world) != "vs_unknown"


async def test_a_failed_check_can_be_retried_and_a_passed_one_cannot(
    world: World, provider: FakeIdentityProvider
) -> None:
    first = await start(world)
    world.checks[BUYER] = replace(
        world.checks[BUYER], status=CheckStatus.FAILED, failure=FailureReason.DECLINED
    )
    summary = await world.as_user(BUYER).identity.summary(BUYER)
    assert (summary.status, summary.failure) == (CheckStatus.FAILED, FailureReason.DECLINED)
    assert await start(world) != first

    passed = replace(world.checks[BUYER], status=CheckStatus.VERIFIED, decided_at=NOW)
    world.checks[BUYER] = passed
    summary = await world.as_user(BUYER).identity.summary(BUYER)
    assert (summary.status, summary.checked_on) == (CheckStatus.VERIFIED, date(2026, 12, 23))
    with pytest.raises(ConflictError, match="already been checked"):
        await start(world)


async def test_a_pass_in_test_mode_means_nothing_to_a_live_service(world: World) -> None:
    world.provider = FakeIdentityProvider()
    await start(world)
    world.checks[BUYER] = replace(world.checks[BUYER], status=CheckStatus.VERIFIED, decided_at=NOW)
    world.provider = FakeIdentityProvider(IdentityMode.LIVE)
    summary = await world.as_user(BUYER).identity.summary(BUYER)
    assert (summary.status, summary.checked_on) == (CheckStatus.NONE, None)
    await start(world)
    assert world.checks[BUYER].mode is IdentityMode.LIVE


@pytest.mark.parametrize(
    "state",
    [SessionState.OPEN, SessionState.FAILED, SessionState.CLOSED],
)
async def test_removing_a_pending_check_erases_its_session(
    world: World, provider: FakeIdentityProvider, state: SessionState
) -> None:
    reference = await start(world)
    provider.finish(reference, state)
    await world.as_user(BUYER).identity.remove(BUYER)
    assert (world.checks, provider.redacted) == ({}, [reference])
    await world.as_user(BUYER).identity.remove(BUYER)


@pytest.mark.parametrize(
    ("state", "failure"),
    [
        (SessionState.PROCESSING, None),
        (SessionState.VERIFIED, None),
        (SessionState.FAILED, FailureReason.UNDER_18),
    ],
)
async def test_a_submitted_check_stays_until_its_result_is_in(
    world: World,
    provider: FakeIdentityProvider,
    state: SessionState,
    failure: FailureReason | None,
) -> None:
    reference = await start(world)
    provider.finish(reference, state, failure=failure)
    with pytest.raises(ConflictError, match="once the result is in"):
        await world.as_user(BUYER).identity.remove(BUYER)
    assert world.checks[BUYER].reference == reference
    assert provider.redacted == []


async def test_a_check_can_start_again_straight_after_removal(
    world: World, provider: FakeIdentityProvider
) -> None:
    seen = set()
    for _ in range(3):
        seen.add(await start(world))
        await world.as_user(BUYER).identity.remove(BUYER)
    assert len(seen) == 3


async def test_removal_works_without_a_provider_and_leaves_other_sessions_alone(
    world: World, provider: FakeIdentityProvider
) -> None:
    theirs = await provider.create(SELLER, idempotency_key="theirs")
    await start(world)
    world.checks[BUYER] = replace(world.checks[BUYER], reference=theirs.reference)
    await world.as_user(BUYER).identity.remove(BUYER)
    assert (world.checks, provider.redacted) == ({}, [])
    await start(world)
    world.provider = None
    await world.as_user(BUYER).identity.remove(BUYER)
    assert world.checks == {}


async def test_an_under_18_result_stays_and_allows_another_check(
    world: World, provider: FakeIdentityProvider
) -> None:
    first = await start(world)
    provider.finish(first, SessionState.ERASED)
    world.checks[BUYER] = replace(
        world.checks[BUYER], status=CheckStatus.FAILED, failure=FailureReason.UNDER_18
    )
    world.found_under_18.add((BUYER, IdentityMode.TEST))
    with pytest.raises(ConflictError, match="18 or over"):
        await world.as_user(BUYER).identity.remove(BUYER)
    second = await start(world)
    assert second != first
    with pytest.raises(ConflictError, match="18 or over"):
        await world.as_user(BUYER).identity.remove(BUYER)
    assert provider.redacted == []


async def test_a_message_becomes_a_decision_and_then_an_erasure(
    world: World, provider: FakeIdentityProvider
) -> None:
    reference = await start(world)
    message = reference.encode()
    assert await events(provider).decide(message, "good") is None
    await events(provider).redact(message, "good")
    assert provider.redacted == []

    provider.finish(reference, SessionState.VERIFIED, born=ADULT)
    for _ in range(2):
        decision = await events(provider).decide(message, "good")
        assert decision is not None
        assert decision.status is CheckStatus.VERIFIED
    assert provider.redacted == []

    await events(provider).redact(message, "good")
    await events(provider).redact(message, "good")
    assert provider.redacted == [reference]
    assert await events(provider).decide(message, "good") is None


async def test_the_age_comes_from_the_document_on_the_adelaide_date(
    world: World, provider: FakeIdentityProvider
) -> None:
    reference = await start(world)
    turns_18_tomorrow = BirthDate(date(2008, 12, 24))
    provider.finish(reference, SessionState.VERIFIED, born=turns_18_tomorrow)
    decision = await events(provider).decide(reference.encode(), "good")
    assert decision is not None
    assert decision.failure is FailureReason.UNDER_18
    # It is already 24 December in Adelaide, although it is still 23 December in UTC.
    later = IdentityEventService(provider=provider, clock=lambda: NOW.replace(hour=14))
    decision = await later.decide(reference.encode(), "good")
    assert decision is not None
    assert decision.failure is None


async def test_messages_from_the_other_mode_or_without_a_signature_do_nothing(
    world: World, provider: FakeIdentityProvider
) -> None:
    reference = await start(world)
    provider.finish(reference, SessionState.VERIFIED, born=ADULT)
    provider.mode = IdentityMode.LIVE
    assert await events(provider).decide(reference.encode(), "good") is None
    await events(provider).redact(reference.encode(), "good")
    assert await events(provider).decide(b"", "good") is None
    with pytest.raises(UnauthenticatedError):
        await events(provider).decide(reference.encode(), "bad")
    with pytest.raises(UnauthenticatedError):
        await events(provider).redact(reference.encode(), "bad")
    assert provider.redacted == []

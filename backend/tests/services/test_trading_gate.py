"""Who may trade, and which actions stay open to everybody."""

from collections.abc import Awaitable, Callable
from dataclasses import replace
from datetime import date, timedelta
from uuid import UUID

import pytest

from garderobe.domain.age import AgeAnswer, BirthDate
from garderobe.domain.errors import AgeCheckRequiredError, AgeRestrictedError, DomainError
from garderobe.domain.identity import IdentityMode
from garderobe.domain.listing import Condition, ListingChanges, ListingRequest
from garderobe.domain.money import Money
from garderobe.domain.nearby import NearbySearch
from garderobe.domain.offer import Offer, OfferResponse
from garderobe.services.handovers import HandoverSketch
from garderobe.services.trading import CONFIRMATION_SECONDS, RecentConfirmations
from tests.builders import (
    BUYER,
    GARMENT,
    HANDOVER,
    LISTING,
    NOW,
    OFFER,
    SELLER,
    THREAD,
    a_handover,
    a_thread,
)
from tests.memory import FakeIdentityProvider, World

Act = Callable[[World], Awaitable[object]]
SKETCH = HandoverSketch("Hall", "Norwood", None, NOW + timedelta(days=1))


def propose(world: World, user_id: UUID) -> Awaitable[object]:
    return world.as_user(user_id).handovers.propose(user_id, THREAD, SKETCH)


# The seller performs every action here.
TRADES: dict[str, Act] = {
    "list": lambda w: w.as_user(SELLER).listings.create(
        SELLER, ListingRequest(garment_id=GARMENT, ask=Money(1), condition=Condition.GOOD)
    ),
    "start": lambda w: w.as_user(SELLER).conversations.start(SELLER, LISTING, "Hi"),
    "send": lambda w: w.as_user(SELLER).conversations.send(SELLER, THREAD, "Hi"),
    "offer": lambda w: w.as_user(SELLER).conversations.make_offer(SELLER, THREAD, Money(1), None),
    "accept": lambda w: w.as_user(SELLER).conversations.respond_to_offer(
        SELLER, OFFER, OfferResponse.ACCEPT
    ),
    "propose": lambda w: propose(w, SELLER),
    "reschedule": lambda w: w.as_user(SELLER).handovers.reschedule(SELLER, HANDOVER, SKETCH),
    "edit": lambda w: w.as_user(SELLER).listings.edit(
        SELLER, LISTING, ListingChanges(negotiable=False)
    ),
    "agree": lambda w: w.as_user(SELLER).handovers.agree(SELLER, HANDOVER),
    "confirm": lambda w: w.as_user(SELLER).handovers.confirm(SELLER, HANDOVER, None, None),
}
ALWAYS_OPEN: dict[str, Act] = {
    "browse": lambda w: w.as_user(SELLER).nearby.search(SELLER, NearbySearch()),
    "view": lambda w: w.as_user(SELLER).listings.view(SELLER, LISTING),
    "guide": lambda w: w.as_user(SELLER).pricing.guide(SELLER, GARMENT),
    "inbox": lambda w: w.as_user(SELLER).conversations.inbox(),
    "read": lambda w: w.as_user(SELLER).conversations.open(SELLER, THREAD),
    "mark read": lambda w: w.as_user(SELLER).conversations.mark_read(THREAD),
    "withdraw": lambda w: w.as_user(SELLER).listings.withdraw(SELLER, LISTING),
    "decline offer": lambda w: w.as_user(SELLER).conversations.respond_to_offer(
        SELLER, OFFER, OfferResponse.DECLINE
    ),
    "withdraw offer": lambda w: w.as_user(BUYER).conversations.withdraw_offer(BUYER, OFFER),
    "decline handover": lambda w: w.as_user(SELLER).handovers.decline(SELLER, HANDOVER),
    "cancel handover": lambda w: w.as_user(SELLER).handovers.cancel(SELLER, HANDOVER),
    "own listings": lambda w: w.as_user(SELLER).listings.mine([], limit=1, offset=0),
    "suburb": lambda w: w.as_user(SELLER).profiles.move_to(SELLER, "Unley"),
    "report": lambda w: w.as_user(BUYER).safety.report_listing(BUYER, LISTING, "Fake"),
    "block": lambda w: w.as_user(SELLER).safety.block(SELLER, BUYER),
}


@pytest.fixture
def busy(world: World) -> World:
    """A conversation with a pending offer and a proposed handover, both from the buyer."""
    world.threads[THREAD] = a_thread()
    world.offers[OFFER] = Offer(OFFER, THREAD, BUYER, Money(4_000))
    world.handovers[HANDOVER] = a_handover()
    return world


def answer(world: World, value: AgeAnswer) -> None:
    for user_id in (SELLER, BUYER):
        world.profiles[user_id] = replace(world.profiles[user_id], age=value)


@pytest.mark.parametrize("act", TRADES.values(), ids=TRADES)
async def test_an_id_that_showed_under_18_stops_every_trade(busy: World, act: Act) -> None:
    busy.provider = FakeIdentityProvider()
    # A recent confirmation is remembered, and it must not hide the result.
    busy.confirmations.remember(SELLER)
    busy.found_under_18.add((SELLER, IdentityMode.TEST))
    with pytest.raises(AgeRestrictedError):
        await act(busy)
    assert busy.messages == []


@pytest.mark.parametrize("act", ALWAYS_OPEN.values(), ids=ALWAYS_OPEN)
async def test_an_id_that_showed_under_18_leaves_the_rest_open(busy: World, act: Act) -> None:
    busy.provider = FakeIdentityProvider()
    busy.found_under_18.add((SELLER, IdentityMode.TEST))
    await act(busy)


async def test_a_result_from_the_other_mode_stops_nobody(busy: World) -> None:
    busy.found_under_18.add((SELLER, IdentityMode.TEST))
    await TRADES["list"](busy)
    busy.provider = FakeIdentityProvider(IdentityMode.LIVE)
    await TRADES["send"](busy)


@pytest.mark.parametrize("act", TRADES.values(), ids=TRADES)
@pytest.mark.parametrize(
    ("value", "error"),
    [
        (AgeAnswer.UNANSWERED, AgeCheckRequiredError),
        (AgeAnswer.DECLINED, AgeRestrictedError),
    ],
)
async def test_every_trade_needs_a_confirmed_adult(
    busy: World, act: Act, value: AgeAnswer, error: type[DomainError]
) -> None:
    answer(busy, value)
    with pytest.raises(error):
        await act(busy)
    assert busy.messages == []


@pytest.mark.parametrize("act", TRADES.values(), ids=TRADES)
async def test_every_trade_is_refused_for_a_birth_date_under_18(busy: World, act: Act) -> None:
    busy.born[SELLER] = BirthDate(date(2009, 1, 1))
    with pytest.raises(AgeRestrictedError):
        await act(busy)


@pytest.mark.parametrize("act", ALWAYS_OPEN.values(), ids=ALWAYS_OPEN)
@pytest.mark.parametrize("value", [AgeAnswer.UNANSWERED, AgeAnswer.DECLINED])
async def test_reading_and_safety_actions_always_work(
    busy: World, act: Act, value: AgeAnswer
) -> None:
    answer(busy, value)
    busy.born = {SELLER: BirthDate(date(2009, 1, 1)), BUYER: BirthDate(date(2009, 1, 1))}
    await act(busy)


async def test_a_no_show_can_be_reported_whatever_the_age_answer(busy: World) -> None:
    await busy.as_user(SELLER).handovers.agree(SELLER, HANDOVER)
    answer(busy, AgeAnswer.DECLINED)
    busy.pass_time(days=2)
    await busy.as_user(SELLER).handovers.report_no_show(SELLER, HANDOVER)


async def test_a_second_message_does_not_read_the_profile_again(busy: World) -> None:
    for _ in range(3):
        await TRADES["send"](busy)
    assert busy.profile_reads == 1


async def test_a_refusal_is_forgotten_as_soon_as_the_person_confirms(busy: World) -> None:
    answer(busy, AgeAnswer.UNANSWERED)
    with pytest.raises(AgeCheckRequiredError):
        await TRADES["send"](busy)
    answer(busy, AgeAnswer.CONFIRMED)
    await TRADES["send"](busy)


async def test_a_birth_date_is_checked_even_after_a_remembered_confirmation(busy: World) -> None:
    await TRADES["send"](busy)
    busy.born[SELLER] = BirthDate(date(2009, 1, 1))
    with pytest.raises(AgeRestrictedError):
        await TRADES["send"](busy)


async def test_seeing_a_declined_profile_clears_a_remembered_confirmation(busy: World) -> None:
    await TRADES["send"](busy)
    answer(busy, AgeAnswer.DECLINED)
    for name in ("list", "send"):
        with pytest.raises(AgeRestrictedError):
            await TRADES[name](busy)


def test_a_confirmation_is_remembered_briefly_and_within_a_limit() -> None:
    now = [0.0]
    recent = RecentConfirmations(clock=lambda: now[0], capacity=1)
    recent.remember(SELLER)
    assert recent.includes(SELLER)
    now[0] = CONFIRMATION_SECONDS
    assert not recent.includes(SELLER)
    recent.remember(SELLER)
    recent.remember(BUYER)
    assert (recent.includes(SELLER), recent.includes(BUYER)) == (False, True)

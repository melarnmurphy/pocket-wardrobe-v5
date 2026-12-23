"""The marketplace from each person's side, with repositories held in memory."""

from collections.abc import Awaitable, Callable
from dataclasses import replace
from datetime import timedelta
from uuid import UUID, uuid4

import pytest

from garderobe.domain.age import AgeAnswer
from garderobe.domain.errors import (
    AgeRestrictedError,
    ConflictError,
    DomainError,
    ForbiddenError,
    InvalidError,
    NotFoundError,
)
from garderobe.domain.handover import HandoverState, PaymentMethod
from garderobe.domain.listing import Condition, ListingChanges, ListingRequest, ListingStatus
from garderobe.domain.money import Money
from garderobe.domain.nearby import NearbySearch
from garderobe.domain.offer import OfferResponse, OfferState
from garderobe.domain.people import LocalProfile
from garderobe.domain.photos import PhotoPath
from garderobe.domain.pricing import Comparable, ComparableKind, PriceBasis
from garderobe.domain.thread import MessageKind, ThreadState
from garderobe.services.handovers import HandoverSketch
from garderobe.services.refusals import explained_by
from tests.builders import BUYER, GARMENT, LISTING, NOW, OTHER_BUYER, SELLER, a_garment, a_listing
from tests.memory import BARE, World

REQUEST = ListingRequest(garment_id=GARMENT, ask=Money(6_000), condition=Condition.GOOD)


async def start(world: World, buyer: UUID = BUYER) -> UUID:
    return await world.as_user(buyer).conversations.start(buyer, LISTING, "Is this available?")


async def propose(world: World, thread_id: UUID, proposer: UUID = BUYER) -> UUID:
    return await world.as_user(proposer).handovers.propose(proposer, thread_id, sketch(days=1))


async def reschedule(world: World, handover_id: UUID, person: UUID = BUYER) -> UUID:
    return await world.as_user(person).handovers.reschedule(person, handover_id, sketch(days=3))


def sketch(days: int) -> HandoverSketch:
    return HandoverSketch("Norwood Town Hall", "Norwood", None, NOW + timedelta(days=days))


async def agreed_plan(world: World, thread_id: UUID) -> UUID:
    handover_id = await propose(world, thread_id)
    await world.as_user(SELLER).handovers.agree(SELLER, handover_id)
    return handover_id


# Listings


async def test_listing_a_piece_stores_the_suburb_and_title(world: World) -> None:
    world.garments[GARMENT] = a_garment(title=None)
    listing_id = await world.as_user(SELLER).listings.create(SELLER, REQUEST)
    listing = world.listings[listing_id]
    assert (listing.suburb, listing.title) == ("Norwood", "blazer")
    assert world.listed == [GARMENT]


@pytest.mark.parametrize(
    ("profile", "error"),
    [
        (LocalProfile(SELLER, "Norwood", AgeAnswer.DECLINED), AgeRestrictedError),
        (LocalProfile(SELLER, None, AgeAnswer.CONFIRMED), InvalidError),
        (LocalProfile(SELLER, "Atlantis", AgeAnswer.CONFIRMED), InvalidError),
    ],
)
async def test_a_seller_needs_to_be_an_adult_with_a_known_suburb(
    world: World, profile: LocalProfile, error: type[DomainError]
) -> None:
    world.profiles[SELLER] = profile
    with pytest.raises(error):
        await world.as_user(SELLER).listings.create(SELLER, REQUEST)


async def test_nobody_lists_a_piece_they_do_not_own(world: World) -> None:
    with pytest.raises(NotFoundError):
        await world.as_user(BUYER).listings.create(BUYER, REQUEST)


async def test_viewing_a_listing_counts_other_people_only(world: World) -> None:
    mine = await world.as_user(SELLER).listings.view(SELLER, LISTING)
    views_after_mine = world.views
    thread_id = await start(world)
    theirs = await world.as_user(BUYER).listings.view(BUYER, LISTING)
    assert (mine.viewed.is_mine, views_after_mine) == (True, 0)
    assert (theirs.viewed.is_mine, theirs.viewed.my_thread_id) == (False, thread_id)
    assert (len(theirs.photo_urls), world.views) == (1, 1)


async def test_withdrawing_explains_each_refusal(world: World) -> None:
    with pytest.raises(ForbiddenError, match="Only the seller"):
        await world.as_user(BUYER).listings.withdraw(BUYER, LISTING)
    with pytest.raises(NotFoundError, match="no longer available"):
        await world.as_user(SELLER).listings.withdraw(SELLER, uuid4())
    await world.as_user(SELLER).listings.withdraw(SELLER, LISTING)
    assert world.listings[LISTING].status is ListingStatus.WITHDRAWN


# Nearby


async def test_nearby_uses_the_viewers_suburb(world: World) -> None:
    page = await world.as_user(BUYER).nearby.search(BUYER, NearbySearch())
    assert page.result.centre is not None
    assert page.result.centre.name == "Unley"
    assert len(page.result.listings) == len(page.photo_urls) == 1


async def test_only_the_returned_page_is_signed(world: World) -> None:
    for number in range(3):
        photos = (PhotoPath(f"{SELLER}/{number}.jpg"), PhotoPath(f"{SELLER}/{number}-back.jpg"))
        listing = a_listing(id=uuid4(), suburb="Glenelg", photos=photos)
        world.listings[listing.id] = listing
    search = NearbySearch(suburb="glenelg", limit=2)
    page = await world.as_user(BUYER).nearby.search(BUYER, search)
    assert set(page.photo_urls) == {item.listing.photos[0] for item in page.result.listings}
    assert (len(page.photo_urls), page.result.total, page.result.next_offset) == (2, 3, 2)
    counts = {pin.suburb.name: pin.count for pin in page.result.pins}
    assert counts == {"Glenelg": 3, "Norwood": 1}


async def test_nearby_without_a_suburb_has_no_centre(world: World) -> None:
    page = await world.as_user(OTHER_BUYER).nearby.search(OTHER_BUYER, NearbySearch(radius_km=40))
    assert (page.result.listings, page.result.centre, page.result.radius_km) == ((), None, 40)


# Conversations and offers


async def test_starting_twice_reuses_the_conversation(world: World) -> None:
    assert await start(world) == await start(world)


async def test_a_seller_cannot_message_themselves(world: World) -> None:
    with pytest.raises(ForbiddenError, match="yourself"):
        await start(world, SELLER)


async def test_an_outsider_cannot_open_or_write_to_a_conversation(world: World) -> None:
    thread_id = await start(world)
    outsider = world.as_user(OTHER_BUYER).conversations
    with pytest.raises(NotFoundError):
        await outsider.open(OTHER_BUYER, thread_id)
    with pytest.raises(NotFoundError, match="conversation"):
        await outsider.send(OTHER_BUYER, thread_id, "Hello")


async def test_a_conversation_shows_the_other_person(world: World) -> None:
    thread_id = await start(world)
    page = await world.as_user(SELLER).conversations.open(SELLER, thread_id)
    assert page.summary.counterpart_id == BUYER
    assert page.counterpart is not None
    assert page.photo_url is not None
    assert [message.body for message in page.messages] == ["Is this available?"]


async def test_a_new_offer_replaces_the_senders_earlier_one(world: World) -> None:
    thread_id = await start(world)
    buyer = world.as_user(BUYER).conversations
    first = await buyer.make_offer(BUYER, thread_id, Money(4_000), None)
    second = await buyer.make_offer(BUYER, thread_id, Money(4_500), "Final offer")
    assert world.offers[first].state is OfferState.WITHDRAWN
    assert world.offers[second].state is OfferState.PENDING


async def test_offer_refusals_are_explained(world: World) -> None:
    thread_id = await start(world)
    buyer, seller = world.as_user(BUYER).conversations, world.as_user(SELLER).conversations
    offer_id = await buyer.make_offer(BUYER, thread_id, Money(4_000), None)
    with pytest.raises(ForbiddenError, match="accept your own offer"):
        await buyer.respond_to_offer(BUYER, offer_id, OfferResponse.ACCEPT)
    with pytest.raises(ForbiddenError, match="only withdraw your own"):
        await seller.withdraw_offer(SELLER, offer_id)
    await seller.respond_to_offer(SELLER, offer_id, OfferResponse.DECLINE)
    with pytest.raises(ConflictError, match="already been declined"):
        await buyer.withdraw_offer(BUYER, offer_id)
    with pytest.raises(NotFoundError, match="offer"):
        await buyer.withdraw_offer(BUYER, uuid4())


async def test_two_buyers_cannot_both_hold_one_piece(world: World) -> None:
    first, second = await start(world), await start(world, OTHER_BUYER)
    offer = await world.as_user(BUYER).conversations.make_offer(BUYER, first, Money(5_000), None)
    other = await world.as_user(OTHER_BUYER).conversations.make_offer(
        OTHER_BUYER, second, Money(6_000), None
    )
    seller = world.as_user(SELLER).conversations
    await seller.respond_to_offer(SELLER, offer, OfferResponse.ACCEPT)

    with pytest.raises(ConflictError, match="held for someone else"):
        await seller.respond_to_offer(SELLER, other, OfferResponse.ACCEPT)
    with pytest.raises(ConflictError, match="held for someone else"):
        await propose(world, second, OTHER_BUYER)
    assert world.listings[LISTING].reserved_for_thread_id == first


async def test_cancelling_frees_the_piece_for_the_second_buyer(world: World) -> None:
    first, second = await start(world), await start(world, OTHER_BUYER)
    seller = world.as_user(SELLER).handovers
    held = await propose(world, first)
    waiting = await propose(world, second, OTHER_BUYER)
    await seller.agree(SELLER, held)
    with pytest.raises(ConflictError, match="held for someone else"):
        await seller.agree(SELLER, waiting)
    await world.as_user(BUYER).handovers.cancel(BUYER, held)
    await seller.agree(SELLER, waiting)
    assert world.listings[LISTING].reserved_for_thread_id == second


async def hold(world: World, thread_id: UUID) -> None:
    offer = await world.as_user(BUYER).conversations.make_offer(
        BUYER, thread_id, Money(5_000), None
    )
    await world.as_user(SELLER).conversations.respond_to_offer(SELLER, offer, OfferResponse.ACCEPT)


async def test_releasing_after_a_quiet_buyer(world: World) -> None:
    first, second = await start(world), await start(world, OTHER_BUYER)
    seller = world.as_user(SELLER).conversations
    with pytest.raises(ConflictError, match="not being held"):
        await seller.release(SELLER, first)
    await hold(world, first)
    with pytest.raises(ConflictError, match="not being held"):
        await seller.release(SELLER, second)
    with pytest.raises(NotFoundError, match="conversation"):
        await world.as_user(OTHER_BUYER).conversations.release(OTHER_BUYER, first)
    assert (await seller.open(SELLER, first)).can_release
    await seller.release(SELLER, first)
    assert world.listings[LISTING].status is ListingStatus.LIVE
    assert not (await seller.open(SELLER, first)).can_release


async def test_releasing_needs_no_age_check(world: World) -> None:
    thread_id = await start(world)
    await hold(world, thread_id)
    world.profiles[BUYER] = replace(world.profiles[BUYER], age=AgeAnswer.DECLINED)
    world.confirmations.forget(BUYER)
    await world.as_user(BUYER).conversations.release(BUYER, thread_id)
    assert world.listings[LISTING].status is ListingStatus.LIVE


async def test_cancelling_keeps_the_piece_when_an_offer_was_accepted(world: World) -> None:
    thread_id = await start(world)
    await hold(world, thread_id)
    handover_id = await propose(world, thread_id)
    seller = world.as_user(SELLER)
    await seller.handovers.agree(SELLER, handover_id)
    with pytest.raises(ConflictError, match="Cancel the handover"):
        await seller.conversations.release(SELLER, thread_id)
    await seller.handovers.cancel(SELLER, handover_id)
    assert world.listings[LISTING].status is ListingStatus.RESERVED
    await seller.conversations.release(SELLER, thread_id)
    assert world.listings[LISTING].status is ListingStatus.LIVE


async def test_a_seller_sees_the_agreed_price_beside_the_right_buyer_only(world: World) -> None:
    first, second = await start(world), await start(world, OTHER_BUYER)
    await hold(world, first)
    prices = {
        (person, thread_id): (
            await world.as_user(person).conversations.open(person, thread_id)
        ).prices.agreed
        for person, thread_id in ((BUYER, first), (SELLER, first), (SELLER, second))
    }
    assert prices == {
        (BUYER, first): Money(5_000),
        (SELLER, first): Money(5_000),
        (SELLER, second): None,
    }
    assert (
        await world.as_user(OTHER_BUYER).conversations.open(OTHER_BUYER, second)
    ).prices.agreed is None


# Handovers


async def test_a_sale_completes_on_the_second_confirmation(world: World) -> None:
    thread_id = await start(world)
    handover_id = await propose(world, thread_id)
    buyer, seller = world.as_user(BUYER).handovers, world.as_user(SELLER).handovers
    await seller.agree(SELLER, handover_id)
    first = await buyer.confirm(BUYER, handover_id, PaymentMethod.CASH, Money(5_500))
    status_after_first = world.listings[LISTING].status
    second = await seller.confirm(SELLER, handover_id, None, None)
    assert (first, status_after_first) == (HandoverState.AGREED, ListingStatus.HANDOVER_ARRANGED)
    assert second is HandoverState.COMPLETED
    assert world.listings[LISTING].status is ListingStatus.SOLD
    await world.as_user(BUYER).conversations.send(BUYER, thread_id, "Thank you!")
    with pytest.raises(ConflictError, match="already complete"):
        await propose(world, thread_id)


async def test_handover_refusals_are_explained(world: World) -> None:
    thread_id = await start(world)
    handover_id = await propose(world, thread_id)
    buyer, seller = world.as_user(BUYER).handovers, world.as_user(SELLER).handovers
    checks: list[tuple[Callable[[], Awaitable[object]], str]] = [
        (lambda: buyer.agree(BUYER, handover_id), "other person needs to answer"),
        (lambda: buyer.decline(BUYER, handover_id), "other person needs to answer"),
        (lambda: buyer.confirm(BUYER, handover_id, None, None), "agree to the handover first"),
        (lambda: buyer.report_no_show(BUYER, handover_id), "agree to the handover first"),
        (lambda: propose(world, thread_id), "Cancel the current handover"),
        (lambda: buyer.cancel(BUYER, uuid4()), "could not be found"),
    ]
    for act, message in checks:
        with pytest.raises(DomainError, match=message):
            await act()
    await seller.agree(SELLER, handover_id)
    with pytest.raises(ConflictError, match="agreed time"):
        await buyer.report_no_show(BUYER, handover_id)


async def test_a_no_show_frees_the_piece(world: World) -> None:
    handover_id = await propose(world, await start(world))
    await world.as_user(SELLER).handovers.agree(SELLER, handover_id)
    world.pass_time(days=2)
    await world.as_user(SELLER).handovers.report_no_show(SELLER, handover_id)
    assert world.handovers[handover_id].no_show_by == BUYER
    assert world.listings[LISTING].status is ListingStatus.LIVE


async def test_a_blocked_conversation_is_closed(world: World) -> None:
    thread_id = await start(world)
    world.threads[thread_id] = replace(world.threads[thread_id], state=ThreadState.BLOCKED)
    with pytest.raises(ConflictError, match="conversation is closed"):
        await world.as_user(BUYER).conversations.send(BUYER, thread_id, "Hello?")


async def test_a_refusal_without_an_explanation_stands() -> None:
    async def nothing_wrong() -> None:
        return None

    with pytest.raises(ConflictError, match=BARE):
        async with explained_by(nothing_wrong):
            raise ConflictError(BARE)


# Pricing and safety


async def test_only_the_owner_gets_a_guide_with_what_they_paid(world: World) -> None:
    world.comparables = [Comparable(ComparableKind.SOLD, Money(n * 1_000)) for n in range(1, 6)]
    guide = await world.as_user(SELLER).pricing.guide(SELLER, GARMENT)
    assert (guide.basis, guide.paid) == (PriceBasis.SOLD, Money(20_000))
    with pytest.raises(NotFoundError):
        await world.as_user(BUYER).pricing.guide(BUYER, GARMENT)


async def test_blocking_and_reporting(world: World) -> None:
    safety = world.as_user(BUYER).safety
    with pytest.raises(InvalidError):
        await safety.block(BUYER, BUYER)
    await safety.block(BUYER, SELLER)
    assert [person.user_id for person in await safety.blocked_people(BUYER)] == [SELLER]
    await safety.unblock(SELLER)
    assert await safety.blocked_people(BUYER) == []

    await safety.report_listing(BUYER, LISTING, "  Not as described ")
    assert world.reports == [(LISTING, BUYER, "Not as described")]
    with pytest.raises(ForbiddenError):
        await world.as_user(SELLER).safety.report_listing(SELLER, LISTING, "Mine")


# Rescheduling


def plan_ids(world: World, thread_id: UUID) -> tuple[UUID | None, UUID | None]:
    plans = world.plans_for(thread_id)
    return (
        plans.current.id if plans.current else None,
        plans.suggestion.id if plans.suggestion else None,
    )


async def test_an_agreed_plan_stands_until_the_change_is_agreed(world: World) -> None:
    thread_id = await start(world)
    plan = await agreed_plan(world, thread_id)
    change = await reschedule(world, plan)

    page = await world.as_user(SELLER).conversations.open(SELLER, thread_id)
    assert page.plans == world.plans_for(thread_id)
    assert plan_ids(world, thread_id) == (plan, change)
    assert world.listings[LISTING].status is ListingStatus.HANDOVER_ARRANGED

    await world.as_user(SELLER).handovers.decline(SELLER, change)
    assert plan_ids(world, thread_id) == (plan, None)

    second = await reschedule(world, plan, SELLER)
    await world.as_user(BUYER).handovers.agree(BUYER, second)
    assert plan_ids(world, thread_id) == (second, None)
    assert world.handovers[plan].state is HandoverState.CANCELLED
    assert world.listings[LISTING].reserved_for_thread_id == thread_id


async def test_an_unanswered_proposal_is_replaced(world: World) -> None:
    thread_id = await start(world)
    first = await propose(world, thread_id)
    second = await reschedule(world, first, SELLER)
    assert plan_ids(world, thread_id) == (second, None)
    assert world.handovers[first].state is HandoverState.CANCELLED


async def test_rescheduling_refusals_are_explained(world: World) -> None:
    thread_id = await start(world)
    plan = await agreed_plan(world, thread_id)
    await reschedule(world, plan)
    with pytest.raises(ConflictError, match="Answer that one first"):
        await reschedule(world, plan, SELLER)
    with pytest.raises(NotFoundError, match="could not be found"):
        await reschedule(world, plan, OTHER_BUYER)
    await world.as_user(BUYER).handovers.confirm(BUYER, plan, None, None)
    assert world.plans_for(thread_id).suggestion is None
    with pytest.raises(ConflictError, match="already confirmed"):
        await reschedule(world, plan)
    with pytest.raises(NotFoundError, match="could not be found"):
        await reschedule(world, uuid4())
    await world.as_user(SELLER).handovers.confirm(SELLER, plan, None, None)
    with pytest.raises(ConflictError, match="already been completed"):
        await reschedule(world, plan)


# Sending once


async def test_a_retry_returns_the_first_message(world: World) -> None:
    buyer, key = world.as_user(BUYER).conversations, uuid4()
    thread_id = await buyer.start(BUYER, LISTING, "Hello", key=key)
    assert await buyer.start(BUYER, LISTING, "Hello", key=key) == thread_id

    sent, offered = uuid4(), uuid4()
    first = await buyer.send(BUYER, thread_id, "Is it lined?", key=sent)
    assert await buyer.send(BUYER, thread_id, "Is it lined?", key=sent) == first
    offer = await buyer.make_offer(BUYER, thread_id, Money(4_000), None, key=offered)
    assert await buyer.make_offer(BUYER, thread_id, Money(4_000), None, key=offered) == offer
    assert world.offers[offer].state is OfferState.PENDING
    assert len(world.messages) == 3

    with pytest.raises(ConflictError):
        await buyer.send(BUYER, thread_id, "Something else", key=sent)


async def test_a_conversation_can_open_with_an_offer(world: World) -> None:
    buyer = world.as_user(BUYER).conversations
    thread_id = await buyer.start(BUYER, LISTING, None, offer=Money(4_000))
    message = world.messages[0]
    assert (message.kind, message.body) == (MessageKind.OFFER, "")
    assert message.offer_amount == Money(4_000)
    assert await buyer.start(BUYER, LISTING, "My best", offer=Money(4_500)) == thread_id
    assert [offer.state for offer in world.offers.values()] == [
        OfferState.WITHDRAWN,
        OfferState.PENDING,
    ]
    with pytest.raises(InvalidError, match="cannot be empty"):
        await buyer.start(BUYER, LISTING, None)


async def test_an_opening_offer_on_a_held_piece_sends_nothing(world: World) -> None:
    await start(world, OTHER_BUYER)
    await hold(world, await start(world))
    before = len(world.messages)
    with pytest.raises(ConflictError, match="held for someone else"):
        await world.as_user(OTHER_BUYER).conversations.start(
            OTHER_BUYER, LISTING, "Mine?", offer=Money(9_000)
        )
    assert len(world.messages) == before


# A seller's own listings


async def test_a_price_change_leaves_open_offers_alone(world: World) -> None:
    buyer, seller = world.as_user(BUYER).conversations, world.as_user(SELLER)
    thread_id = await buyer.start(BUYER, LISTING, None, offer=Money(4_000))
    offer = next(iter(world.offers))
    changes = ListingChanges(ask=Money(7_000), brand=None, title=" Linen jacket ")
    await seller.listings.edit(SELLER, LISTING, changes)
    listing = world.listings[LISTING]
    assert (listing.ask, listing.brand, listing.title) == (Money(7_000), None, "Linen jacket")
    assert listing.description == "Worn a few times."
    page = await seller.conversations.open(SELLER, thread_id)
    assert page.messages[0].offer_state is OfferState.PENDING
    await seller.conversations.respond_to_offer(SELLER, offer, OfferResponse.ACCEPT)
    assert world.agreed[LISTING] == Money(4_000)


async def test_edit_refusals_are_explained(world: World) -> None:
    changes = ListingChanges(negotiable=False)
    with pytest.raises(ForbiddenError, match="Only the seller"):
        await world.as_user(BUYER).listings.edit(BUYER, LISTING, changes)
    with pytest.raises(NotFoundError, match="no longer available"):
        await world.as_user(SELLER).listings.edit(SELLER, uuid4(), changes)
    await hold(world, await start(world))
    with pytest.raises(ConflictError, match="being held"):
        await world.as_user(SELLER).listings.edit(SELLER, LISTING, changes)
    world.listings[LISTING] = a_listing(status=ListingStatus.WITHDRAWN)
    with pytest.raises(ConflictError, match="no longer on sale"):
        await world.as_user(SELLER).listings.edit(SELLER, LISTING, changes)


async def test_a_seller_pages_through_their_own_listings(world: World) -> None:
    for status in (ListingStatus.SOLD, ListingStatus.WITHDRAWN):
        listing = a_listing(id=uuid4(), status=status)
        world.listings[listing.id] = listing
    seller = world.as_user(SELLER).listings
    first = await seller.mine([], limit=2, offset=0)
    assert (len(first.shelf.listings), first.shelf.total, first.shelf.next_offset) == (2, 3, 2)
    assert (await seller.mine([], limit=2, offset=2)).shelf.next_offset is None
    sold = await seller.mine([ListingStatus.SOLD], limit=2, offset=0)
    assert [it.listing.status for it in sold.shelf.listings] == [ListingStatus.SOLD]
    assert (await world.as_user(BUYER).listings.mine([], limit=2, offset=0)).shelf.total == 0


async def test_a_person_moves_to_a_suburb_from_the_list(world: World) -> None:
    profiles = world.as_user(OTHER_BUYER).profiles
    suburb = await profiles.move_to(OTHER_BUYER, " st peters, SA ")
    assert suburb.name == "St Peters"
    with pytest.raises(InvalidError, match="closest suburb"):
        await profiles.move_to(OTHER_BUYER, "Sydney")
    assert world.profiles[OTHER_BUYER].suburb == "st peters"

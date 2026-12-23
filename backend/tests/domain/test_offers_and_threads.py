from dataclasses import replace
from uuid import UUID, uuid4

import pytest

from garderobe.domain.errors import ConflictError, ForbiddenError, NotFoundError
from garderobe.domain.handover import Handover, HandoverState
from garderobe.domain.listing import PrivateDetails
from garderobe.domain.money import Money
from garderobe.domain.offer import Offer, OfferResponse, OfferState
from garderobe.domain.thread import Role, SalePrices, ThreadState
from tests.builders import BUYER, OFFER, OTHER_BUYER, SELLER, THREAD, a_handover, a_thread


def an_offer(state: OfferState = OfferState.PENDING) -> Offer:
    return Offer(OFFER, THREAD, BUYER, Money(4_000), state)


def test_the_other_person_answers_an_offer() -> None:
    assert an_offer().respond(SELLER, OfferResponse.ACCEPT).state is OfferState.ACCEPTED
    assert an_offer().respond(SELLER, OfferResponse.DECLINE).state is OfferState.DECLINED


@pytest.mark.parametrize("response", list(OfferResponse))
def test_nobody_answers_their_own_offer(response: OfferResponse) -> None:
    with pytest.raises(ForbiddenError):
        an_offer().respond(BUYER, response)


def test_only_the_sender_withdraws_an_offer() -> None:
    assert an_offer().withdraw(BUYER).state is OfferState.WITHDRAWN
    with pytest.raises(ForbiddenError):
        an_offer().withdraw(SELLER)


@pytest.mark.parametrize("state", set(OfferState) - {OfferState.PENDING})
def test_an_answered_offer_cannot_change(state: OfferState) -> None:
    with pytest.raises(ConflictError, match=state):
        an_offer(state).respond(SELLER, OfferResponse.ACCEPT)
    with pytest.raises(ConflictError, match=state):
        an_offer(state).withdraw(BUYER)


def test_roles_and_outsiders() -> None:
    thread = a_thread()
    assert thread.role_of(BUYER) is Role.BUYER
    assert thread.role_of(SELLER).other is Role.BUYER
    assert thread.counterpart_of(BUYER) == SELLER
    for outsider in (OTHER_BUYER, uuid4()):
        with pytest.raises(NotFoundError):
            thread.role_of(outsider)


def test_closed_conversations_take_no_offers() -> None:
    for state in (ThreadState.OPEN, ThreadState.HANDOVER_ARRANGED):
        a_thread(state=state).ensure_open_for(BUYER)
    for state in set(ThreadState) - {ThreadState.OPEN, ThreadState.HANDOVER_ARRANGED}:
        with pytest.raises(ConflictError):
            a_thread(state=state).ensure_open_for(BUYER)


def test_a_finished_sale_still_takes_messages() -> None:
    a_thread(state=ThreadState.COMPLETED).ensure_can_receive_message_from(BUYER)
    with pytest.raises(ConflictError):
        a_thread(state=ThreadState.BLOCKED).ensure_can_receive_message_from(BUYER)


@pytest.mark.parametrize("person", [BUYER, SELLER])
@pytest.mark.parametrize(
    "handover",
    [None, *(a_handover(state=it) for it in set(HandoverState) - {HandoverState.AGREED})],
)
def test_either_person_can_release_a_held_piece(person: UUID, handover: Handover | None) -> None:
    thread = a_thread(holds_piece=True)
    thread.ensure_can_be_released_by(person, handover)
    assert thread.can_be_released_by(person, handover)


def test_a_release_is_refused_with_a_reason() -> None:
    held = a_thread(holds_piece=True)
    agreed = a_handover(state=HandoverState.AGREED)
    with pytest.raises(NotFoundError):
        held.ensure_can_be_released_by(OTHER_BUYER, None)
    with pytest.raises(ConflictError, match="not being held"):
        a_thread().ensure_can_be_released_by(SELLER, None)
    with pytest.raises(ConflictError, match="Cancel the handover"):
        held.ensure_can_be_released_by(SELLER, agreed)
    with pytest.raises(ConflictError, match="already complete"):
        replace(held, state=ThreadState.COMPLETED).ensure_can_be_released_by(SELLER, None)
    assert not held.can_be_released_by(SELLER, agreed)


def test_prices_appear_only_in_the_conversation_that_made_the_sale() -> None:
    details = PrivateDetails(agreed_price=Money(5_000), sold_for=Money(4_500))
    known = SalePrices(Money(5_000), Money(4_500))
    assert a_thread(holds_piece=True).prices_from(details) == known
    assert a_thread(state=ThreadState.COMPLETED).prices_from(details) == known
    assert a_thread().prices_from(details) == SalePrices()
    assert a_thread(holds_piece=True).prices_from(None) == SalePrices()

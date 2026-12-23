from collections.abc import Callable
from datetime import datetime, timedelta

import pytest

from garderobe.domain.errors import (
    ConflictError,
    DomainError,
    ForbiddenError,
    InvalidError,
    NotFoundError,
)
from garderobe.domain.handover import (
    Handover,
    HandoverPlan,
    HandoverPlans,
    HandoverState,
    PaymentMethod,
)
from garderobe.domain.money import Money
from tests.builders import BUYER, NOW, OTHER_BUYER, SELLER, a_handover

LATER = NOW + timedelta(days=2)
Action = Callable[[Handover], Handover]

ACTIONS: dict[str, tuple[Action, HandoverState, set[HandoverState]]] = {
    "agree": (
        lambda it: it.agree(SELLER, NOW),
        HandoverState.AGREED,
        {HandoverState.PROPOSED},
    ),
    "decline": (
        lambda it: it.decline(SELLER),
        HandoverState.CANCELLED,
        {HandoverState.PROPOSED},
    ),
    "cancel": (
        lambda it: it.cancel(BUYER),
        HandoverState.CANCELLED,
        {HandoverState.PROPOSED, HandoverState.AGREED},
    ),
    "no-show": (
        lambda it: it.report_no_show(BUYER, LATER),
        HandoverState.MISSED,
        {HandoverState.AGREED},
    ),
    "confirm": (
        lambda it: it.confirm(BUYER, LATER, None, None).confirm(SELLER, LATER, None, None),
        HandoverState.COMPLETED,
        # Confirming a completed handover again changes nothing.
        {HandoverState.AGREED, HandoverState.COMPLETED},
    ),
}


@pytest.mark.parametrize("state", list(HandoverState))
@pytest.mark.parametrize("name", list(ACTIONS))
def test_every_transition(name: str, state: HandoverState) -> None:
    act, result, allowed = ACTIONS[name]
    handover = a_handover(state=state)
    if state in allowed:
        assert act(handover).state is result
    else:
        with pytest.raises(ConflictError):
            act(handover)


@pytest.mark.parametrize(
    "act",
    [
        lambda it: it.agree(OTHER_BUYER, NOW),
        lambda it: it.decline(OTHER_BUYER),
        lambda it: it.cancel(OTHER_BUYER),
        lambda it: it.report_no_show(OTHER_BUYER, LATER),
        lambda it: it.confirm(OTHER_BUYER, LATER, None, None),
    ],
)
def test_an_outsider_learns_nothing(act: Action) -> None:
    with pytest.raises(NotFoundError):
        act(a_handover(state=HandoverState.AGREED))


def test_the_proposer_cannot_answer_their_own_proposal() -> None:
    with pytest.raises(ForbiddenError):
        a_handover().agree(BUYER, NOW)
    with pytest.raises(ForbiddenError):
        a_handover().decline(BUYER)


def test_a_time_that_has_passed_cannot_be_agreed() -> None:
    with pytest.raises(ConflictError, match="time has passed"):
        a_handover().agree(SELLER, LATER)


@pytest.mark.parametrize(("reporter", "missing"), [(BUYER, SELLER), (SELLER, BUYER)])
def test_a_no_show_names_the_other_person(reporter: object, missing: object) -> None:
    agreed = a_handover(state=HandoverState.AGREED)
    assert agreed.report_no_show(reporter, LATER).no_show_by == missing  # type: ignore[arg-type]


def test_a_no_show_waits_for_the_agreed_time() -> None:
    with pytest.raises(ConflictError, match="agreed time"):
        a_handover(state=HandoverState.AGREED).report_no_show(BUYER, NOW)


def test_a_no_show_is_refused_once_someone_confirmed() -> None:
    confirmed = a_handover(state=HandoverState.AGREED, seller_confirmed=True)
    with pytest.raises(ConflictError, match="already confirmed"):
        confirmed.report_no_show(BUYER, LATER)


def test_one_confirmation_does_not_complete_the_sale() -> None:
    agreed = a_handover(state=HandoverState.AGREED)
    once = agreed.confirm(BUYER, LATER, PaymentMethod.CASH, Money(4_000))
    twice = once.confirm(BUYER, LATER, PaymentMethod.PAYID, Money(1))
    assert once.state is HandoverState.AGREED
    assert twice == once


def test_the_second_person_completes_the_sale() -> None:
    done = (
        a_handover(state=HandoverState.AGREED)
        .confirm(BUYER, LATER, PaymentMethod.CASH, Money(4_000))
        .confirm(SELLER, LATER, None, None)
    )
    assert done.state is HandoverState.COMPLETED
    assert done.completed_at == LATER
    assert (done.payment_method, done.paid) == (PaymentMethod.CASH, Money(4_000))


def test_two_different_amounts_are_both_ignored() -> None:
    done = (
        a_handover(state=HandoverState.AGREED)
        .confirm(BUYER, LATER, None, Money(4_000))
        .confirm(SELLER, LATER, None, Money(5_000))
    )
    assert done.paid is None


def test_a_new_proposal_waits_for_the_current_one_to_finish() -> None:
    for state in HandoverState:
        handover = a_handover(state=state)
        if state.is_finished:
            handover.ensure_can_be_replaced()
        else:
            with pytest.raises(ConflictError):
                handover.ensure_can_be_replaced()


@pytest.mark.parametrize(
    ("place", "at"),
    [
        ("  ", LATER),
        ("x" * 161, LATER),
        ("Town Hall", NOW),
        ("Town Hall", LATER.replace(tzinfo=None)),
    ],
)
def test_a_plan_needs_a_place_and_a_future_time(place: str, at: datetime) -> None:
    with pytest.raises(InvalidError) as caught:
        HandoverPlan.compose(
            place_name=place, place_suburb="Norwood", place_note=" ", at=at, now=NOW
        )
    assert isinstance(caught.value, DomainError)


@pytest.mark.parametrize("state", list(HandoverState))
def test_only_an_unfinished_plan_can_be_rescheduled(state: HandoverState) -> None:
    handover = a_handover(state=state)
    if state.is_finished:
        with pytest.raises(ConflictError, match="has already been"):
            handover.ensure_can_be_rescheduled_by(SELLER, None)
    else:
        handover.ensure_can_be_rescheduled_by(SELLER, None)
        with pytest.raises(NotFoundError):
            handover.ensure_can_be_rescheduled_by(OTHER_BUYER, None)


def test_an_agreed_plan_takes_one_suggestion_until_somebody_confirms() -> None:
    agreed = a_handover(state=HandoverState.AGREED)
    with pytest.raises(ConflictError, match="Answer that one first"):
        agreed.ensure_can_be_rescheduled_by(BUYER, a_handover())
    with pytest.raises(ConflictError, match="already confirmed"):
        agreed.confirm(BUYER, LATER, None, None).ensure_can_be_rescheduled_by(SELLER, None)


def test_plans_put_the_agreed_one_first() -> None:
    proposed, agreed = a_handover(), a_handover(state=HandoverState.AGREED)
    missed, cancelled = (
        a_handover(state=state) for state in (HandoverState.MISSED, HandoverState.CANCELLED)
    )
    assert HandoverPlans.of([]) == HandoverPlans()
    assert HandoverPlans.of([proposed, agreed]) == HandoverPlans(agreed, proposed)
    assert HandoverPlans.of([agreed, proposed]) == HandoverPlans(agreed, proposed)
    assert HandoverPlans.of([cancelled, agreed]) == HandoverPlans(agreed)
    assert HandoverPlans.of([proposed, missed]) == HandoverPlans(proposed)
    assert HandoverPlans.of([cancelled, missed]) == HandoverPlans(cancelled)

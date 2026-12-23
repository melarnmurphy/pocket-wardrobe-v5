"""What a finished session proves."""

from datetime import UTC, date, datetime

import pytest

from garderobe.domain.age import BirthDate
from garderobe.domain.identity import (
    CheckStatus,
    FailureReason,
    IdentityCheck,
    IdentityMode,
    IdentitySession,
    SessionState,
    StoredCheck,
)
from tests.builders import BUYER

TODAY = date(2026, 12, 23)


def a_result(state: SessionState = SessionState.VERIFIED, **changes: object) -> IdentitySession:
    values: dict[str, object] = {
        "person_id": BUYER,
        "selfie_required": True,
        "born": BirthDate(date(1990, 1, 1)),
        **changes,
    }
    return IdentitySession("vs_1", IdentityMode.TEST, state, **values)  # type: ignore[arg-type]


@pytest.mark.parametrize(
    ("session", "failure"),
    [
        (a_result(), None),
        (a_result(born=BirthDate(date(2008, 12, 23))), None),
        (a_result(born=BirthDate(date(2008, 12, 24))), FailureReason.UNDER_18),
        (a_result(born=None), FailureReason.OTHER),
        (a_result(selfie_required=False), FailureReason.OTHER),
        (a_result(SessionState.FAILED), FailureReason.OTHER),
        (
            a_result(SessionState.FAILED, failure=FailureReason.SELFIE_MISMATCH),
            FailureReason.SELFIE_MISMATCH,
        ),
    ],
)
def test_the_outcome_of_a_finished_session(
    session: IdentitySession, failure: FailureReason | None
) -> None:
    decision = IdentityCheck().decide(session, TODAY)
    assert decision is not None
    assert decision.failure is failure
    assert decision.status is (CheckStatus.FAILED if failure else CheckStatus.VERIFIED)
    assert (decision.person_id, decision.reference) == (BUYER, "vs_1")


@pytest.mark.parametrize(
    "state",
    [SessionState.OPEN, SessionState.PROCESSING, SessionState.CLOSED, SessionState.ERASED],
)
def test_an_unfinished_or_erased_session_is_never_a_failure(state: SessionState) -> None:
    assert IdentityCheck().decide(a_result(state), TODAY) is None


def test_a_session_that_names_nobody_is_left_alone() -> None:
    assert IdentityCheck().decide(a_result(person_id=None), TODAY) is None


def test_a_session_does_not_print_its_birth_date_or_address() -> None:
    text = repr(a_result(url="https://provider.test/secret"))
    assert "1990" not in text
    assert "secret" not in text


@pytest.mark.parametrize(
    ("status", "checked_on"),
    [(CheckStatus.VERIFIED, date(2026, 12, 24)), (CheckStatus.FAILED, None)],
)
def test_the_date_is_in_adelaide_and_only_for_a_pass(
    status: CheckStatus, checked_on: date | None
) -> None:
    decided = datetime(2026, 12, 23, 14, 0, tzinfo=UTC)
    check = StoredCheck("vs_1", IdentityMode.TEST, status, None, "v1", decided)
    assert check.checked_on == checked_on

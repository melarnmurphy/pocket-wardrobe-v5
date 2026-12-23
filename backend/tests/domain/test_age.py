from datetime import UTC, date, datetime

import pytest

from garderobe.domain.age import AgeAnswer, BirthDate, TradingAgeRule, adelaide_date
from garderobe.domain.errors import AgeCheckRequiredError, AgeRestrictedError

RULE = TradingAgeRule()
TODAY = date(2026, 12, 23)
ADULT = BirthDate(date(2008, 12, 23))
UNDER_18 = BirthDate(date(2008, 12, 24))


def test_a_confirmed_person_can_trade() -> None:
    RULE.ensure_can_trade(AgeAnswer.CONFIRMED, None, TODAY)
    RULE.ensure_can_trade(AgeAnswer.CONFIRMED, ADULT, TODAY)


def test_someone_who_never_answered_is_asked_to() -> None:
    with pytest.raises(AgeCheckRequiredError):
        RULE.ensure_can_trade(AgeAnswer.UNANSWERED, None, TODAY)


def test_someone_who_declined_is_refused() -> None:
    with pytest.raises(AgeRestrictedError):
        RULE.ensure_can_trade(AgeAnswer.DECLINED, ADULT, TODAY)


@pytest.mark.parametrize("answer", list(AgeAnswer))
def test_a_birth_date_under_18_refuses_whatever_was_pressed(answer: AgeAnswer) -> None:
    with pytest.raises(AgeRestrictedError):
        RULE.ensure_can_trade(answer, UNDER_18, TODAY)


def test_a_birth_date_never_grants_anything() -> None:
    with pytest.raises(AgeCheckRequiredError):
        RULE.ensure_can_trade(AgeAnswer.UNANSWERED, ADULT, TODAY)


@pytest.mark.parametrize(
    ("born", "day", "age"),
    [
        (date(2008, 12, 23), date(2026, 12, 22), 17),
        (date(2008, 12, 23), date(2026, 12, 23), 18),
        (date(2008, 2, 29), date(2026, 2, 28), 17),
        (date(2008, 2, 29), date(2026, 3, 1), 18),
    ],
)
def test_age_changes_on_the_birthday(born: date, day: date, age: int) -> None:
    assert BirthDate(born).age_on(day) == age


@pytest.mark.parametrize("raw", ["2008-12-23", " 2008-12-23 ", "2008-12-23T00:00:00Z"])
def test_a_birth_date_is_read_from_text(raw: str) -> None:
    assert BirthDate.read(raw) == ADULT


@pytest.mark.parametrize("raw", [None, "", "23/12/2008", "2008-13-40", 20081223, {}, []])
def test_an_unreadable_birth_date_is_ignored(raw: object) -> None:
    assert BirthDate.read(raw) is None


def test_today_is_the_date_in_adelaide() -> None:
    # Adelaide is 10 hours and 30 minutes ahead of UTC in December.
    assert adelaide_date(datetime(2026, 12, 22, 13, 29, tzinfo=UTC)) == date(2026, 12, 22)
    assert adelaide_date(datetime(2026, 12, 22, 13, 30, tzinfo=UTC)) == date(2026, 12, 23)

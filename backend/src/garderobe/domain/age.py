"""The age rule: trading is for people aged 18 or over."""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date, datetime
from enum import StrEnum
from zoneinfo import ZoneInfo

from garderobe.domain.errors import AgeCheckRequiredError, AgeRestrictedError

ADELAIDE = ZoneInfo("Australia/Adelaide")
TRADING_AGE = 18

_LEADING_DATE = re.compile(r"\d{4}-\d{2}-\d{2}(?=$|T)")


def adelaide_date(moment: datetime) -> date:
    return moment.astimezone(ADELAIDE).date()


class AgeAnswer(StrEnum):
    """What the person said when they were asked whether they are 18 or over."""

    UNANSWERED = "unanswered"
    CONFIRMED = "confirmed"
    DECLINED = "declined"


@dataclass(frozen=True, slots=True)
class BirthDate:
    value: date

    @classmethod
    def read(cls, raw: object) -> BirthDate | None:
        """Read an ISO date, or return None when there is nothing readable."""
        match = _LEADING_DATE.match(raw.strip()) if isinstance(raw, str) else None
        if match is None:
            return None
        try:
            return cls(date.fromisoformat(match.group()))
        except ValueError:
            return None

    def age_on(self, day: date) -> int:
        had_birthday = (day.month, day.day) >= (self.value.month, self.value.day)
        return day.year - self.value.year - (0 if had_birthday else 1)


@dataclass(frozen=True, slots=True)
class TradingAgeRule:
    minimum_age: int = TRADING_AGE

    def ensure_old_enough(self, born: BirthDate | None, today: date) -> None:
        """Refuse a birth date that is too recent.

        People can edit their own birth date, so an older one proves nothing and grants nothing.
        """
        if born and born.age_on(today) < self.minimum_age:
            raise AgeRestrictedError

    def ensure_can_trade(self, answer: AgeAnswer, born: BirthDate | None, today: date) -> None:
        self.ensure_old_enough(born, today)
        if answer is AgeAnswer.DECLINED:
            raise AgeRestrictedError
        if answer is not AgeAnswer.CONFIRMED:
            raise AgeCheckRequiredError

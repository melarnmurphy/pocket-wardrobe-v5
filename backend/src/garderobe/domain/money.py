"""Amounts of money, held as whole cents so that arithmetic is exact."""

from __future__ import annotations

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal
from functools import total_ordering

from garderobe.domain.errors import InvalidError

MAX_CENTS = 10_000_000


@total_ordering
@dataclass(frozen=True, slots=True)
class Money:
    """An amount in one currency. Two currencies are never compared or combined."""

    cents: int
    currency: str = "AUD"

    def __post_init__(self) -> None:
        if self.cents < 0:
            raise InvalidError("A price cannot be less than zero.")

    @classmethod
    def priced(cls, cents: int) -> Money:
        """Build a price that a person typed, which has an upper limit to catch slips."""
        if cents > MAX_CENTS:
            raise InvalidError(f"A price cannot be more than {cls(MAX_CENTS)}.")
        return cls(cents)

    @classmethod
    def from_decimal(cls, amount: Decimal, currency: str = "AUD") -> Money:
        cents = (amount * 100).quantize(Decimal(1), rounding=ROUND_HALF_UP)
        return cls(int(cents), currency)

    def per(self, count: int) -> Money:
        """Spread the amount over a count, where a count below one is treated as one."""
        share = (Decimal(self.cents) / max(count, 1)).quantize(Decimal(1), rounding=ROUND_HALF_UP)
        return Money(int(share), self.currency)

    def __lt__(self, other: Money) -> bool:
        if self.currency != other.currency:
            raise ValueError("Two currencies cannot be compared.")
        return self.cents < other.cents

    def __str__(self) -> str:
        dollars, cents = divmod(self.cents, 100)
        symbol = "A$" if self.currency == "AUD" else f"{self.currency} "
        return f"{symbol}{dollars:,}" + (f".{cents:02d}" if cents else "")

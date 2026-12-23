"""The price guide, which is honest or silent and never invents a range."""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from enum import StrEnum

from garderobe.domain.garment import Garment
from garderobe.domain.listing import Condition
from garderobe.domain.money import Money


class ComparableKind(StrEnum):
    ASKING = "asking"
    SOLD = "sold"


class PriceBasis(StrEnum):
    SOLD = "sold"
    ASKING = "asking"
    INSUFFICIENT = "insufficient"


class AskPosition(StrEnum):
    BELOW = "below"
    WITHIN = "within"
    ABOVE = "above"


@dataclass(frozen=True, slots=True)
class Comparable:
    """An anonymous price for a similar piece."""

    kind: ComparableKind
    price: Money
    brand: str | None = None
    condition: Condition | None = None
    listed_on: date | None = None

    def is_brand(self, brand: str | None) -> bool:
        if not brand or not self.brand:
            return False
        return self.brand.strip().casefold() == brand.strip().casefold()


@dataclass(frozen=True, slots=True)
class PriceRange:
    low: Money
    high: Money

    def position_of(self, ask: Money) -> AskPosition:
        if ask < self.low:
            return AskPosition.BELOW
        return AskPosition.ABOVE if ask > self.high else AskPosition.WITHIN


@dataclass(frozen=True, slots=True)
class PriceGuide:
    """The answer for a seller. What they paid is included because only they can ask."""

    basis: PriceBasis
    range: PriceRange | None
    sample_size: int
    ask_position: AskPosition | None
    reasons: tuple[str, ...]
    paid: Money | None
    wear_count: int
    cost_per_wear: Money | None


class PriceEstimator:
    """Turns comparables into a guide, using sales in preference to asking prices."""

    def __init__(self, minimum_sample: int = 5) -> None:
        self._minimum = minimum_sample

    def estimate(
        self,
        garment: Garment,
        comparables: Iterable[Comparable],
        *,
        condition: Condition | None = None,
        ask: Money | None = None,
    ) -> PriceGuide:
        pool = tuple(comparables)
        for kind in (ComparableKind.SOLD, ComparableKind.ASKING):
            sample = tuple(item for item in pool if item.kind is kind)
            if len(sample) >= self._minimum:
                return self._guide(garment, kind, sample, condition, ask)
        return self._insufficient(garment, pool)

    def _guide(
        self,
        garment: Garment,
        kind: ComparableKind,
        sample: tuple[Comparable, ...],
        condition: Condition | None,
        ask: Money | None,
    ) -> PriceGuide:
        same_brand = tuple(item for item in sample if item.is_brand(garment.brand))
        uses_brand = len(same_brand) >= self._minimum
        chosen = same_brand if uses_brand else sample
        prices = [item.price for item in chosen]
        price_range = PriceRange(self.percentile(prices, 25), self.percentile(prices, 75))
        position = price_range.position_of(ask) if ask else None
        return PriceGuide(
            basis=PriceBasis(kind.value),
            range=price_range,
            sample_size=len(chosen),
            ask_position=position,
            reasons=self._reasons(garment, kind, chosen, uses_brand, condition, position),
            paid=garment.paid,
            wear_count=garment.wear_count,
            cost_per_wear=garment.cost_per_wear,
        )

    def _insufficient(self, garment: Garment, pool: tuple[Comparable, ...]) -> PriceGuide:
        reason = (
            "There are not enough similar pieces nearby to suggest a fair range yet. "
            f"A range needs at least {self._minimum} sales or {self._minimum} asking prices."
        )
        return PriceGuide(
            basis=PriceBasis.INSUFFICIENT,
            range=None,
            sample_size=len(pool),
            ask_position=None,
            reasons=(reason,),
            paid=garment.paid,
            wear_count=garment.wear_count,
            cost_per_wear=garment.cost_per_wear,
        )

    @staticmethod
    def percentile(prices: Sequence[Money], percent: int) -> Money:
        """Interpolate between the two nearest prices, rounded to the nearest cent."""
        if not prices:
            raise ValueError("A percentile needs at least one price.")
        ordered = sorted(prices)
        rank = Decimal(len(ordered) - 1) * percent / 100
        lower = int(rank)
        upper = min(lower + 1, len(ordered) - 1)
        gap = ordered[upper].cents - ordered[lower].cents
        cents = ordered[lower].cents + gap * (rank - lower)
        return Money(int(Decimal(cents).quantize(Decimal(1), rounding=ROUND_HALF_UP)))

    @staticmethod
    def _reasons(
        garment: Garment,
        kind: ComparableKind,
        chosen: tuple[Comparable, ...],
        uses_brand: bool,
        condition: Condition | None,
        position: AskPosition | None,
    ) -> tuple[str, ...]:
        source = "completed sales" if kind is ComparableKind.SOLD else "current asking prices"
        subject = f"{garment.brand} pieces" if uses_brand else "similar pieces"
        reasons = [f"The range comes from {len(chosen)} {source} for {subject}."]
        if kind is ComparableKind.ASKING:
            reasons.append("Asking prices can be higher than what people finally pay.")
        if garment.brand and not uses_brand:
            reasons.append(f"There were too few {garment.brand} pieces to compare on their own.")
        if condition:
            matching = sum(item.condition is condition for item in chosen)
            reasons.append(f"{matching} of the {len(chosen)} were described as {condition}.")
        if position is AskPosition.WITHIN:
            reasons.append("Your price sits within the range.")
        elif position:
            reasons.append(f"Your price sits {position} the range.")
        return tuple(reasons)

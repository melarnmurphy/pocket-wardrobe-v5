import pytest

from garderobe.domain.listing import Condition
from garderobe.domain.money import Money
from garderobe.domain.pricing import (
    AskPosition,
    Comparable,
    ComparableKind,
    PriceBasis,
    PriceEstimator,
)
from tests.builders import a_garment

ESTIMATOR = PriceEstimator()
SOLD, ASKING = ComparableKind.SOLD, ComparableKind.ASKING


def prices(kind: ComparableKind, *dollars: int, brand: str | None = None) -> list[Comparable]:
    return [Comparable(kind, Money(amount * 100), brand, Condition.GOOD) for amount in dollars]


def test_five_sales_are_enough_and_come_before_asking_prices() -> None:
    pool = prices(SOLD, 10, 20, 30, 40, 50) + prices(ASKING, *[500] * 20)
    guide = ESTIMATOR.estimate(a_garment(), pool)
    assert guide.basis is PriceBasis.SOLD
    assert guide.range is not None
    assert (guide.range.low, guide.range.high) == (Money(2_000), Money(4_000))
    assert guide.sample_size == 5


def test_four_sales_fall_back_to_asking_prices() -> None:
    pool = prices(SOLD, 1, 2, 3, 4) + prices(ASKING, 10, 20, 30, 40, 50)
    guide = ESTIMATOR.estimate(a_garment(), pool)
    assert guide.basis is PriceBasis.ASKING
    assert guide.sample_size == 5
    assert any("Asking prices" in reason for reason in guide.reasons)


def test_too_few_of_each_kind_gives_no_range() -> None:
    pool = prices(SOLD, 1, 2, 3, 4) + prices(ASKING, 1, 2, 3, 4)
    guide = ESTIMATOR.estimate(a_garment(), pool, ask=Money(100))
    assert guide.basis is PriceBasis.INSUFFICIENT
    assert guide.range is None
    assert guide.ask_position is None
    assert guide.sample_size == 8


def test_no_comparables_at_all_gives_no_range() -> None:
    assert ESTIMATOR.estimate(a_garment(), []).basis is PriceBasis.INSUFFICIENT


@pytest.mark.parametrize(
    ("dollars", "low", "high"),
    [((10, 20, 30, 40, 50, 60), 2_250, 4_750), ((50, 10, 40, 20, 30), 2_000, 4_000)],
)
def test_percentiles_are_interpolated_whatever_the_order(
    dollars: tuple[int, ...], low: int, high: int
) -> None:
    guide = ESTIMATOR.estimate(a_garment(), prices(SOLD, *dollars))
    assert guide.range is not None
    assert (guide.range.low.cents, guide.range.high.cents) == (low, high)


def test_a_percentile_rounds_half_a_cent_up() -> None:
    assert PriceEstimator.percentile([Money(1), Money(2)], 50) == Money(2)
    with pytest.raises(ValueError, match="at least one"):
        PriceEstimator.percentile([], 50)


def test_five_of_the_same_brand_are_preferred() -> None:
    pool = prices(SOLD, 1, 1, 1, 1, 1) + prices(SOLD, *[80] * 5, brand=" country road ")
    guide = ESTIMATOR.estimate(a_garment(), pool)
    assert guide.range is not None
    assert guide.range.low == Money(8_000)
    assert guide.sample_size == 5
    assert "Country Road" in guide.reasons[0]


def test_four_of_the_same_brand_use_the_whole_sample() -> None:
    pool = prices(SOLD, 1) + prices(SOLD, *[80] * 4, brand="Country Road")
    guide = ESTIMATOR.estimate(a_garment(), pool)
    assert guide.sample_size == 5
    assert any("too few Country Road" in reason for reason in guide.reasons)


@pytest.mark.parametrize(
    ("ask", "position"),
    [
        (1_999, AskPosition.BELOW),
        (2_000, AskPosition.WITHIN),
        (4_000, AskPosition.WITHIN),
        (4_001, AskPosition.ABOVE),
    ],
)
def test_the_ask_is_placed_against_the_range(ask: int, position: AskPosition) -> None:
    guide = ESTIMATOR.estimate(a_garment(), prices(SOLD, 10, 20, 30, 40, 50), ask=Money(ask))
    assert guide.ask_position is position


def test_condition_is_counted_and_not_used_to_hide_prices() -> None:
    guide = ESTIMATOR.estimate(
        a_garment(), prices(SOLD, 10, 20, 30, 40, 50), condition=Condition.WORN
    )
    assert "0 of the 5 were described as worn." in guide.reasons


def test_cost_per_wear_needs_a_known_price() -> None:
    known = ESTIMATOR.estimate(a_garment(), [])
    unknown = ESTIMATOR.estimate(a_garment(paid=None), [])
    assert (known.paid, known.cost_per_wear) == (Money(20_000), Money(5_000))
    assert (unknown.paid, unknown.cost_per_wear) == (None, None)

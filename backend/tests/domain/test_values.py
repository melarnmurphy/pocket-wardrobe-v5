from decimal import Decimal

import pytest

from garderobe.domain.errors import InvalidError
from garderobe.domain.money import MAX_CENTS, Money
from garderobe.domain.people import LocalProfile
from garderobe.domain.photos import Bucket, PhotoPath
from garderobe.domain.suburbs import SuburbDirectory
from garderobe.domain.text import optional_text, required_text
from tests.builders import BUYER, SELLER

DIRECTORY = SuburbDirectory.adelaide()


@pytest.mark.parametrize(
    ("cents", "text"), [(0, "A$0"), (2_500, "A$25"), (2_550, "A$25.50"), (123_456_7, "A$12,345.67")]
)
def test_money_reads_naturally(cents: int, text: str) -> None:
    assert str(Money(cents)) == text


def test_money_refuses_a_negative_or_unreasonable_price() -> None:
    with pytest.raises(InvalidError):
        Money(-1)
    with pytest.raises(InvalidError):
        Money.priced(MAX_CENTS + 1)


def test_money_converts_and_divides_exactly() -> None:
    assert Money.from_decimal(Decimal("49.95")) == Money(4_995)
    assert Money(1_000).per(3) == Money(333)
    assert Money(1_000).per(0) == Money(1_000)


def test_money_never_compares_two_currencies() -> None:
    with pytest.raises(ValueError, match="currencies"):
        assert Money(1) < Money(2, "USD")


def test_directory_keeps_every_ported_suburb_with_a_postcode() -> None:
    assert len(DIRECTORY) == 20
    assert all(len(suburb.postcode) == 4 for suburb in DIRECTORY.search("", limit=50))


@pytest.mark.parametrize("name", ["norwood", " Norwood, SA ", "NORWOOD south australia"])
def test_directory_resolves_what_people_type(name: str) -> None:
    suburb = DIRECTORY.resolve(name)
    assert suburb is not None
    assert (suburb.name, suburb.lat, suburb.lng) == ("Norwood", -34.9203, 138.6295)


@pytest.mark.parametrize("name", [None, "", "Sydney"])
def test_directory_does_not_guess(name: str | None) -> None:
    assert DIRECTORY.resolve(name) is None


def test_search_puts_the_start_of_the_name_first() -> None:
    assert [suburb.name for suburb in DIRECTORY.search("adel")] == [
        "Adelaide",
        "North Adelaide",
        "Port Adelaide",
    ]
    assert [suburb.name for suburb in DIRECTORY.search("5067")] == ["Norwood"]


def test_distance_is_symmetric_and_plausible() -> None:
    city, glenelg = DIRECTORY.resolve("adelaide"), DIRECTORY.resolve("glenelg")
    assert city is not None
    assert glenelg is not None
    assert city.distance_km(glenelg) == pytest.approx(9.5, abs=0.5)
    assert city.distance_km(glenelg) == pytest.approx(glenelg.distance_km(city))


@pytest.mark.parametrize(
    ("path", "bucket"),
    [
        ("u/draft-crops/s/a.jpg", Bucket.CUTOUTS),
        ("u/pipeline-cutouts/1-coat.png", Bucket.CUTOUTS),
        ("u/local-listing/g/a.jpg", Bucket.ORIGINALS),
        ("u/a.jpg", Bucket.ORIGINALS),
        ("u/other/draft-crops/a.jpg", Bucket.ORIGINALS),
        ("u/other/pipeline-cutouts/a.png", Bucket.ORIGINALS),
        ("draft-crops/a.jpg", Bucket.ORIGINALS),
        ("draft-crops", Bucket.ORIGINALS),
    ],
)
def test_the_second_folder_decides_the_bucket(path: str, bucket: Bucket) -> None:
    assert PhotoPath(path).bucket is bucket


@pytest.mark.parametrize(
    "path",
    [f"{BUYER}/a.jpg", "a.jpg", f"{SELLER}", f"{SELLER}/../{BUYER}/a.jpg", f"{SELLER}//a.jpg"],
)
def test_photo_must_sit_in_the_sellers_own_folder(path: str) -> None:
    with pytest.raises(InvalidError):
        PhotoPath(path).ensure_belongs_to(SELLER)


def test_selling_needs_a_known_suburb() -> None:
    with pytest.raises(InvalidError, match="suburb"):
        LocalProfile(SELLER).selling_suburb(DIRECTORY)


def test_text_is_trimmed_and_bounded() -> None:
    assert required_text("  hello ", label="The message", maximum=5) == "hello"
    assert optional_text("   ", label="The note", maximum=5) is None
    with pytest.raises(InvalidError, match="cannot be empty"):
        required_text("  ", label="The message", maximum=5)
    with pytest.raises(InvalidError, match="longer than 5"):
        required_text("hello!", label="The message", maximum=5)

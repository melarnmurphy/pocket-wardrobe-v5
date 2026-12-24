import json
from importlib.resources import files

import pytest

from garderobe.domain.suburbs import Suburb, SuburbDirectory

DIRECTORY = SuburbDirectory.adelaide()

# The list held only these until December 2026, so people have saved these names. Each row
# has the centre that was saved with the name.
FIRST_SUBURBS = [
    ("Adelaide", "5000", -34.9285, 138.6007),
    ("North Adelaide", "5006", -34.9081, 138.5942),
    ("Norwood", "5067", -34.9203, 138.6295),
    ("Unley", "5061", -34.9497, 138.6062),
    ("Glenelg", "5045", -34.9805, 138.5183),
    ("Prospect", "5082", -34.8814, 138.5942),
    ("Burnside", "5066", -34.9328, 138.6428),
    ("Walkerville", "5081", -34.8994, 138.6103),
    ("West Lakes", "5021", -34.8686, 138.5028),
    ("Henley Beach", "5022", -34.9161, 138.4956),
    ("Mawson Lakes", "5095", -34.8083, 138.6161),
    ("Modbury", "5092", -34.8306, 138.6842),
    ("Marion", "5043", -35.0092, 138.5586),
    ("Brighton", "5048", -35.0161, 138.5217),
    ("Mitcham", "5062", -34.9781, 138.6194),
    ("St Peters", "5069", -34.9042, 138.6153),
    ("Campbelltown", "5074", -34.8969, 138.6614),
    ("Port Adelaide", "5015", -34.8464, 138.5031),
    ("Semaphore", "5019", -34.8386, 138.4886),
    ("Hindmarsh", "5007", -34.9067, 138.5722),
]
# The first list placed these more than a kilometre from the official centre.
MOVED = {"Burnside", "Walkerville", "Campbelltown", "Port Adelaide"}


def names(query: str) -> list[str]:
    return [suburb.name for suburb in DIRECTORY.search(query)]


def test_the_directory_loses_no_row_to_a_repeated_name() -> None:
    rows = json.loads(files("garderobe").joinpath("data/suburbs.json").read_text(encoding="utf-8"))
    assert len(DIRECTORY) == len(rows) > 1_800
    for row in rows:
        suburb = Suburb(**row)
        assert DIRECTORY.resolve(row["name"]) == suburb
        # Search holds one suburb for each name, so a clash would hide one of the two.
        assert suburb in DIRECTORY.search(row["name"], limit=1)


@pytest.mark.parametrize(("name", "postcode", "lat", "lng"), FIRST_SUBURBS)
def test_a_name_saved_from_the_first_list_still_resolves(
    name: str, postcode: str, lat: float, lng: float
) -> None:
    suburb = DIRECTORY.resolve(name.lower())
    assert suburb is not None
    assert (suburb.name, suburb.postcode) == (name, postcode)
    moved_km = suburb.distance_km(Suburb(name, postcode, lat, lng))
    assert (1 < moved_km < 2.5) if name in MOVED else moved_km < 1


@pytest.mark.parametrize("name", ["norwood", " Norwood, SA ", "NORWOOD south australia"])
def test_directory_resolves_what_people_type(name: str) -> None:
    suburb = DIRECTORY.resolve(name)
    assert suburb is not None
    assert (suburb.name, suburb.lat, suburb.lng) == ("Norwood", -34.921, 138.632)


@pytest.mark.parametrize(
    ("typed", "name"),
    [
        ("Mt Barker", "Mount Barker"),
        ("mt. barker, SA", "Mount Barker"),
        ("Pt Adelaide", "Port Adelaide"),
        ("Saint Peters", "St Peters"),
        ("ohalloran hill", "O'Halloran Hill"),
        ("O\u2019Halloran Hill", "O'Halloran Hill"),
        ("mil lel", "Mil-Lel"),
    ],
)
def test_common_spellings_find_the_official_name(typed: str, name: str) -> None:
    suburb = DIRECTORY.resolve(typed)
    assert suburb is not None
    assert suburb.name == name
    assert names(typed)[0] == name


@pytest.mark.parametrize("name", [None, "", "Sydney", "Norw"])
def test_directory_does_not_guess(name: str | None) -> None:
    assert DIRECTORY.resolve(name) is None


def test_search_puts_the_start_of_the_name_first() -> None:
    assert names("adel") == [
        "Adelaide",
        "Adelaide Airport",
        "North Adelaide",
        "Port Adelaide",
        "Cadell",
        "Cadell Lagoon",
    ]


def test_search_prefers_suburbs_near_the_city() -> None:
    assert names("nor")[:2] == ["North Adelaide", "Norwood"]
    assert names("")[0] == "Adelaide"


def test_search_puts_an_exact_name_before_a_longer_one() -> None:
    assert names("salisbury")[0] == "Salisbury"
    assert names("mount barker")[0] == "Mount Barker"


def test_the_start_of_salisbury_is_not_read_as_the_state() -> None:
    assert all(name.startswith("Sa") for name in names("sa"))


def test_search_finds_every_suburb_in_a_postcode() -> None:
    assert set(names("5067")) == {"Beulah Park", "Kent Town", "Norwood", "Rose Park"}


@pytest.mark.parametrize("query", ["", "a", "5", "mount"])
def test_search_returns_at_most_twenty(query: str) -> None:
    assert len(DIRECTORY.search(query)) == 20


def test_distance_is_symmetric_and_plausible() -> None:
    city, glenelg = DIRECTORY.resolve("adelaide"), DIRECTORY.resolve("glenelg")
    assert city is not None
    assert glenelg is not None
    assert city.distance_km(glenelg) == pytest.approx(9.5, abs=0.5)
    assert city.distance_km(glenelg) == pytest.approx(glenelg.distance_km(city))

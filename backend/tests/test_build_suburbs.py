import json
from typing import Any

import pytest

from scripts.build_suburbs import build, render


def feature(name: str = "NORWOOD", postcode: str = "5067", lat: float = -34.92074) -> Any:
    return {
        "attributes": {"suburb": name, "postcode": postcode},
        "centroid": {"x": 138.63151, "y": lat},
    }


def test_rows_are_sorted_rounded_and_keep_a_leading_zero() -> None:
    rows = build({"features": [feature(), feature("AMATA", "0872", -26.1277)]}, fewest=2)
    assert rows == [
        {"name": "Amata", "postcode": "0872", "lat": -26.128, "lng": 138.632},
        {"name": "Norwood", "postcode": "5067", "lat": -34.921, "lng": 138.632},
    ]
    assert json.loads(render(rows)) == rows
    assert len(render(rows).splitlines()) == 4


@pytest.mark.parametrize(
    ("capitals", "written"),
    [
        ("O'HALLORAN HILL", "O'Halloran Hill"),
        ("MIL-LEL", "Mil-Lel"),
        ("MCLAREN VALE", "McLaren Vale"),
        ("PORT MACDONNELL", "Port MacDonnell"),
        ("MACCLESFIELD", "Macclesfield"),
        ("KINGSTON SE", "Kingston SE"),
    ],
)
def test_names_are_written_the_usual_way(capitals: str, written: str) -> None:
    assert build({"features": [feature(capitals)]}, fewest=1)[0]["name"] == written


@pytest.mark.parametrize(
    ("source", "problem"),
    [
        ({"error": {"code": 500}}, "error"),
        ({"features": [feature()], "exceededTransferLimit": True}, "part of the list"),
        ({"features": [feature()]}, "Only 1"),
        ({"features": [feature(), feature()]}, "twice"),
        ({"features": [feature(postcode="506")]}, "Unexpected"),
        ({"features": [feature("<B>NORWOOD")]}, "Unexpected"),
        ({"features": [feature(lat=-12.46)]}, "outside"),
    ],
)
def test_a_source_that_looks_wrong_stops_the_build(source: dict[str, Any], problem: str) -> None:
    with pytest.raises(ValueError, match=problem):
        build(source)

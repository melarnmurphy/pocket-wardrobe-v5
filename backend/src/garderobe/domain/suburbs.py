"""Suburbs, which are the finest location that Garderobe ever holds or shows."""

from __future__ import annotations

import json
import re
from collections.abc import Iterable
from dataclasses import dataclass
from functools import cache
from importlib.resources import files
from math import asin, cos, radians, sin, sqrt

from garderobe.domain.errors import InvalidError

EARTH_RADIUS_KM = 6371.0
_STATE_SUFFIX = re.compile(r",?\s*\b(sa|south australia)$")
_SPACES = re.compile(r"\s+")
_APOSTROPHES = re.compile(r"['\u2018\u2019`.]")
_WRITTEN_AS = {"mt": "mount", "pt": "port", "saint": "st"}


@dataclass(frozen=True, slots=True)
class Suburb:
    """A suburb with its approximate public centre."""

    name: str
    postcode: str
    lat: float
    lng: float

    @staticmethod
    def normalise(text: str) -> str:
        """Reduce what a person typed to a comparable form, without the state."""
        cleaned = _SPACES.sub(" ", text.strip().lower())
        return _STATE_SUFFIX.sub("", cleaned).strip()

    @property
    def key(self) -> str:
        return self.normalise(self.name)

    def distance_km(self, other: Suburb) -> float:
        """Return the great-circle distance between the two centres."""
        lat_a, lat_b = radians(self.lat), radians(other.lat)
        half_lat = sin((lat_b - lat_a) / 2) ** 2
        half_lng = sin(radians(other.lng - self.lng) / 2) ** 2
        return 2 * EARTH_RADIUS_KM * asin(sqrt(half_lat + cos(lat_a) * cos(lat_b) * half_lng))


# The city centre, which decides the order of equal matches.
_CITY = Suburb("Adelaide", "5000", -34.9285, 138.6007)


def _searchable(text: str) -> str:
    """Ignore the differences in how people write a name, such as "Mt" and "OHalloran"."""
    # "sa" alone is the start of Salisbury, rather than a state with no suburb before it.
    cleaned = Suburb.normalise(text) or text.strip().lower()
    words = _APOSTROPHES.sub("", cleaned).replace("-", " ").split()
    return " ".join(_WRITTEN_AS.get(word, word) for word in words)


def _match_rank(name: str, postcode: str, query: str) -> int | None:
    """Rank a match so that the whole name comes first, or return None for no match."""
    if query in (name, postcode):
        return 0
    if name.startswith(query) or postcode.startswith(query):
        return 1
    if f" {query}" in name:
        return 2
    return 3 if query in name else None


class SuburbDirectory:
    """The suburbs that local selling covers."""

    def __init__(self, suburbs: Iterable[Suburb]) -> None:
        # Most people live near the city, so its closest suburbs lead every list.
        self._suburbs = tuple(
            sorted(suburbs, key=lambda suburb: (suburb.distance_km(_CITY), suburb.key))
        )
        self._by_key = {suburb.key: suburb for suburb in self._suburbs}
        self._by_searchable = {_searchable(suburb.name): suburb for suburb in self._suburbs}

    def __len__(self) -> int:
        return len(self._suburbs)

    def resolve(self, name: str | None) -> Suburb | None:
        """Find the suburb that a person named, whatever its case, state suffix or "Mt"."""
        if not name:
            return None
        return self._by_key.get(Suburb.normalise(name)) or self._by_searchable.get(
            _searchable(name)
        )

    def require(self, name: str) -> Suburb:
        suburb = self.resolve(name)
        if suburb is None:
            raise InvalidError(
                "Local selling does not reach that suburb yet. "
                "Choose the closest suburb from the list."
            )
        return suburb

    def search(self, query: str, limit: int = 20) -> tuple[Suburb, ...]:
        """Return the best matches, or the suburbs around the city when the query is empty."""
        wanted = _searchable(query)
        if not wanted:
            return self._suburbs[:limit]
        ranked = [
            (rank, suburb)
            for name, suburb in self._by_searchable.items()
            if (rank := _match_rank(name, suburb.postcode, wanted)) is not None
        ]
        # The sort is stable, so equal matches stay in order of distance from the city.
        ranked.sort(key=lambda pair: pair[0])
        return tuple(suburb for _, suburb in ranked[:limit])

    @classmethod
    def adelaide(cls) -> SuburbDirectory:
        """Return every South Australian suburb and locality, nearest to Adelaide first."""
        return _south_australia()


@cache
def _south_australia() -> SuburbDirectory:
    """Read data/suburbs.json once, which is the only list in the project."""
    text = files("garderobe").joinpath("data/suburbs.json").read_text(encoding="utf-8")
    return SuburbDirectory(Suburb(**row) for row in json.loads(text))

"""Suburbs, which are the finest location that Garderobe ever holds or shows."""

from __future__ import annotations

import json
import re
from collections.abc import Iterable
from dataclasses import dataclass
from importlib.resources import files
from math import asin, cos, radians, sin, sqrt

from garderobe.domain.errors import InvalidError

EARTH_RADIUS_KM = 6371.0
_STATE_SUFFIX = re.compile(r",?\s*\b(sa|south australia)$")
_SPACES = re.compile(r"\s+")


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

    def match_rank(self, query: str) -> int | None:
        """Rank the match so that the start of the name comes first, or None for no match."""
        if self.key.startswith(query) or self.postcode.startswith(query):
            return 0
        if any(word.startswith(query) for word in self.key.split()):
            return 1
        return 2 if query in self.key else None


class SuburbDirectory:
    """The suburbs that local selling covers."""

    def __init__(self, suburbs: Iterable[Suburb]) -> None:
        self._suburbs = tuple(sorted(suburbs, key=lambda suburb: suburb.key))
        self._by_key = {suburb.key: suburb for suburb in self._suburbs}

    def __len__(self) -> int:
        return len(self._suburbs)

    def resolve(self, name: str | None) -> Suburb | None:
        """Find the suburb that a person named, whatever its case or state suffix."""
        return self._by_key.get(Suburb.normalise(name)) if name else None

    def require(self, name: str) -> Suburb:
        suburb = self.resolve(name)
        if suburb is None:
            raise InvalidError(
                "Local selling does not reach that suburb yet. "
                "Choose the closest suburb from the list."
            )
        return suburb

    def search(self, query: str, limit: int = 20) -> tuple[Suburb, ...]:
        """Return matches with the closest first, or the first few when the query is empty."""
        normalised = Suburb.normalise(query)
        if not normalised:
            return self._suburbs[:limit]
        ranked = [
            (rank, suburb)
            for suburb in self._suburbs
            if (rank := suburb.match_rank(normalised)) is not None
        ]
        ranked.sort(key=lambda pair: pair[0])
        return tuple(suburb for _, suburb in ranked[:limit])

    @classmethod
    def adelaide(cls) -> SuburbDirectory:
        """Return the suburbs in data/suburbs.json, which is the only list in the project."""
        text = files("garderobe").joinpath("data/suburbs.json").read_text(encoding="utf-8")
        return cls(Suburb(**row) for row in json.loads(text))

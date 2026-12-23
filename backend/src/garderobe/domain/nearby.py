"""The search for listings near someone's suburb."""

from __future__ import annotations

from collections import Counter
from collections.abc import Mapping
from dataclasses import dataclass
from enum import StrEnum
from uuid import UUID

from garderobe.domain.errors import InvalidError
from garderobe.domain.listing import Listing
from garderobe.domain.money import Money
from garderobe.domain.suburbs import Suburb, SuburbDirectory

MIN_RADIUS_KM = 5
MAX_RADIUS_KM = 100
DEFAULT_RADIUS_KM = 30
DEFAULT_PAGE = 48
MAX_PAGE = 200
MAX_OFFSET = 100_000


class NearbySort(StrEnum):
    CLOSEST = "closest"
    NEWEST = "newest"
    PRICE = "price"


@dataclass(frozen=True, slots=True)
class NearbyListing:
    listing: Listing
    distance_km: float


@dataclass(frozen=True, slots=True)
class NearbySearch:
    """What a person is looking for. The defaults match the profile defaults."""

    radius_km: int = DEFAULT_RADIUS_KM
    sort: NearbySort = NearbySort.CLOSEST
    category: str | None = None
    size: str | None = None
    max_price: Money | None = None
    suburb: str | None = None
    limit: int = DEFAULT_PAGE
    offset: int = 0

    def __post_init__(self) -> None:
        if not MIN_RADIUS_KM <= self.radius_km <= MAX_RADIUS_KM:
            raise InvalidError(
                f"The radius must be from {MIN_RADIUS_KM} to {MAX_RADIUS_KM} kilometres."
            )
        if not 1 <= self.limit <= MAX_PAGE:
            raise InvalidError(f"A page can hold from 1 to {MAX_PAGE} listings.")
        if not 0 <= self.offset <= MAX_OFFSET:
            raise InvalidError("That page does not exist.")


@dataclass(frozen=True, slots=True)
class NearbyMatches:
    """One page of matches, with counts that cover every page.

    `by_suburb` ignores the chosen suburb, and `total` does not.
    """

    listings: tuple[NearbyListing, ...]
    total: int
    by_suburb: Mapping[str, int]


@dataclass(frozen=True, slots=True)
class SuburbPin:
    """A map pin for a whole suburb, which counts listings and never places one."""

    suburb: Suburb
    count: int


@dataclass(frozen=True, slots=True)
class NearbyResult:
    listings: tuple[NearbyListing, ...]
    pins: tuple[SuburbPin, ...]
    centre: Suburb | None
    radius_km: int
    total: int
    next_offset: int | None

    @classmethod
    def build(
        cls,
        matches: NearbyMatches,
        search: NearbySearch,
        centre: Suburb,
        directory: SuburbDirectory,
    ) -> NearbyResult:
        end = search.offset + len(matches.listings)
        has_more = bool(matches.listings) and end < matches.total
        return cls(
            listings=matches.listings,
            pins=cls._pins(matches.by_suburb, directory),
            centre=centre,
            radius_km=search.radius_km,
            total=matches.total,
            next_offset=end if has_more else None,
        )

    @classmethod
    def without_centre(cls, search: NearbySearch) -> NearbyResult:
        """Return an empty result for someone who has not set a suburb yet."""
        return cls((), (), None, search.radius_km, 0, None)

    @staticmethod
    def _pins(by_suburb: Mapping[str, int], directory: SuburbDirectory) -> tuple[SuburbPin, ...]:
        """Place each pin at the directory's own centre, so no stored point is ever shown."""
        counts: Counter[Suburb] = Counter()
        for name, count in by_suburb.items():
            if suburb := directory.resolve(name):
                counts[suburb] += count
        return tuple(SuburbPin(suburb, count) for suburb, count in counts.most_common())


@dataclass(frozen=True, slots=True)
class ViewedListing:
    """A listing together with what this viewer needs beside it."""

    listing: Listing
    is_mine: bool
    my_thread_id: UUID | None

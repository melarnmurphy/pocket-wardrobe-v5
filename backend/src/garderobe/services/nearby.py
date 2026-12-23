"""Finding listings around the viewer's own suburb."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from uuid import UUID

from garderobe.domain.nearby import NearbyResult, NearbySearch
from garderobe.domain.photos import PhotoPath
from garderobe.domain.suburbs import Suburb, SuburbDirectory
from garderobe.repositories.protocols import ListingRepository, PhotoSigner, ProfileRepository


@dataclass(frozen=True, slots=True)
class NearbyPage:
    result: NearbyResult
    photo_urls: Mapping[PhotoPath, str]


class NearbyService:
    def __init__(
        self,
        *,
        listings: ListingRepository,
        profiles: ProfileRepository,
        photos: PhotoSigner,
        suburbs: SuburbDirectory,
    ) -> None:
        self._listings = listings
        self._profiles = profiles
        self._photos = photos
        self._suburbs = suburbs

    def suburbs(self, query: str) -> tuple[Suburb, ...]:
        return self._suburbs.search(query)

    async def search(self, viewer_id: UUID, search: NearbySearch) -> NearbyPage:
        profile = await self._profiles.own(viewer_id)
        centre = profile.home(self._suburbs)
        if centre is None:
            return NearbyPage(NearbyResult.without_centre(search), {})
        found = await self._listings.nearby(centre, search)
        result = NearbyResult.build(found, search, centre, self._suburbs)
        # A card shows one photo, and the listing's own page signs the rest.
        covers = [item.listing.photos[0] for item in result.listings if item.listing.photos]
        return NearbyPage(result, await self._photos.sign(covers))

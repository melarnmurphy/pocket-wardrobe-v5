"""Listing a piece for sale, reading a listing and withdrawing it."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from uuid import UUID

from garderobe.domain.errors import DomainError, NotFoundError
from garderobe.domain.listing import (
    Listing,
    ListingChanges,
    ListingRequest,
    ListingStatus,
    NewListing,
    Shelf,
)
from garderobe.domain.nearby import ViewedListing
from garderobe.domain.people import PublicSeller
from garderobe.domain.photos import PhotoPath
from garderobe.domain.suburbs import SuburbDirectory
from garderobe.repositories.protocols import (
    GarmentRepository,
    ListingRepository,
    PhotoSigner,
    ProfileRepository,
    ThreadRepository,
)
from garderobe.services.refusals import explained_by
from garderobe.services.trading import TradingGate

logger = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class ListingPage:
    viewed: ViewedListing
    seller: PublicSeller | None
    photo_urls: Mapping[PhotoPath, str]
    removed_after_report: bool = False
    """Only ever true for the seller."""


@dataclass(frozen=True, slots=True)
class ShelfPage:
    shelf: Shelf
    photo_urls: Mapping[PhotoPath, str]


class ListingService:
    def __init__(
        self,
        *,
        listings: ListingRepository,
        garments: GarmentRepository,
        profiles: ProfileRepository,
        threads: ThreadRepository,
        photos: PhotoSigner,
        suburbs: SuburbDirectory,
        gate: TradingGate,
    ) -> None:
        self._listings = listings
        self._garments = garments
        self._profiles = profiles
        self._threads = threads
        self._photos = photos
        self._suburbs = suburbs
        self._gate = gate

    async def create(self, seller_id: UUID, request: ListingRequest) -> UUID:
        garment, profile = await asyncio.gather(
            self._garments.find_owned(request.garment_id, seller_id),
            self._profiles.own(seller_id),
        )
        await self._gate.ensure_profile_can_trade(profile)
        if garment is None:
            raise NotFoundError("That piece could not be found.")
        listing = NewListing.compose(
            request, garment, profile.selling_suburb(self._suburbs), seller_id
        )
        listing_id = await self._listings.create(listing, seller_id)
        try:
            await self._garments.mark_listed(garment.id, seller_id)
        except DomainError:
            # The listing is live by now, so a failed wardrobe label must not look like a
            # failed listing and lead the seller to try again.
            logger.exception("The piece could not be marked as listed.")
        return listing_id

    async def view(self, viewer_id: UUID, listing_id: UUID) -> ListingPage:
        listing, details, thread_id = await asyncio.gather(
            self._listings.find(listing_id),
            self._listings.private_details(listing_id),
            self._threads.find_as_buyer(listing_id, viewer_id),
        )
        if listing is None:
            raise NotFoundError("This listing is no longer available.")
        listing = listing.knowing(details)
        is_mine = listing.is_sold_by(viewer_id)
        seller, signed, _ = await asyncio.gather(
            self._profiles.public_seller(listing.seller_id),
            self._photos.sign(listing.photos),
            self._count_view(listing, is_mine),
        )
        removed = is_mine and details is not None and details.removed_after_report
        return ListingPage(ViewedListing(listing, is_mine, thread_id), seller, signed, removed)

    async def mine(
        self, statuses: Sequence[ListingStatus], *, limit: int, offset: int
    ) -> ShelfPage:
        shelf = await self._listings.own(statuses, limit, offset)
        covers = [item.listing.photos[0] for item in shelf.listings if item.listing.photos]
        return ShelfPage(shelf, await self._photos.sign(covers))

    async def edit(self, user_id: UUID, listing_id: UUID, changes: ListingChanges) -> None:
        """Change a live listing. Offers keep their own amounts, so they stay open."""
        checked = changes.validated_for(user_id)
        await self._gate.ensure_can_trade(user_id)
        async with explained_by(
            lambda: self._explain(listing_id, lambda it: it.ensure_can_be_edited_by(user_id))
        ):
            await self._listings.edit(listing_id, checked)

    async def withdraw(self, user_id: UUID, listing_id: UUID) -> None:
        async with explained_by(
            lambda: self._explain(listing_id, lambda it: it.ensure_can_be_withdrawn_by(user_id))
        ):
            await self._listings.withdraw(listing_id)

    async def _explain(self, listing_id: UUID, rule: Callable[[Listing], None]) -> None:
        listing = await self._listings.find(listing_id)
        if listing is None:
            raise NotFoundError("This listing is no longer available.")
        rule(listing)

    async def _count_view(self, listing: Listing, is_mine: bool) -> None:
        """Count a view when possible, because a counter must never stop the page."""
        if is_mine:
            return
        try:
            await self._listings.record_view(listing.id)
        except DomainError:
            logger.warning("A listing view could not be counted.")

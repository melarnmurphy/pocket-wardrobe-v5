"""Blocking a person and reporting a listing."""

from __future__ import annotations

from collections.abc import Sequence
from uuid import UUID

from garderobe.domain.errors import InvalidError, NotFoundError
from garderobe.domain.people import BlockedPerson
from garderobe.domain.text import required_text
from garderobe.repositories.protocols import BlockRepository, ListingRepository


class SafetyService:
    def __init__(self, *, blocks: BlockRepository, listings: ListingRepository) -> None:
        self._blocks = blocks
        self._listings = listings

    async def blocked_people(self, user_id: UUID) -> Sequence[BlockedPerson]:
        return await self._blocks.blocked_by(user_id)

    async def block(self, user_id: UUID, other_id: UUID) -> None:
        if user_id == other_id:
            raise InvalidError("You cannot block yourself.")
        await self._blocks.block(other_id)

    async def unblock(self, other_id: UUID) -> None:
        await self._blocks.unblock(other_id)

    async def report_listing(self, user_id: UUID, listing_id: UUID, reason: str) -> None:
        cleaned = required_text(reason, label="The reason", maximum=500)
        listing = await self._listings.find(listing_id)
        if listing is None:
            raise NotFoundError("This listing is no longer available.")
        listing.ensure_can_be_reported_by(user_id)
        await self._listings.report(listing_id, user_id, cleaned)

"""The signed-in person's own place, which decides where their pieces are listed."""

from __future__ import annotations

from uuid import UUID

from garderobe.domain.suburbs import Suburb, SuburbDirectory
from garderobe.repositories.protocols import ProfileRepository


class ProfileService:
    def __init__(self, *, profiles: ProfileRepository, suburbs: SuburbDirectory) -> None:
        self._profiles = profiles
        self._suburbs = suburbs

    async def move_to(self, user_id: UUID, name: str) -> Suburb:
        """Save a suburb from the directory, so its centre is always known and never typed."""
        suburb = self._suburbs.require(name)
        await self._profiles.settle_in(user_id, suburb)
        return suburb

"""Checks a person's age before anything that buys or sells."""

from __future__ import annotations

import asyncio
import time
from collections import OrderedDict
from collections.abc import Callable
from datetime import UTC, datetime
from uuid import UUID

from garderobe.domain.age import AgeAnswer, BirthDate, TradingAgeRule, adelaide_date
from garderobe.domain.errors import AgeRestrictedError
from garderobe.domain.identity import IdentityMode
from garderobe.domain.people import LocalProfile
from garderobe.repositories.protocols import IdentityCheckRepository, ProfileRepository

Clock = Callable[[], datetime]

CONFIRMATION_SECONDS = 300


def utc_now() -> datetime:
    return datetime.now(UTC)


class RecentConfirmations:
    """Remembers who confirmed, so that a conversation does not read the profile each time.

    Refusals are never kept, which means that confirming takes effect at once.
    """

    def __init__(self, clock: Callable[[], float] = time.monotonic, capacity: int = 50_000) -> None:
        self._clock = clock
        self._capacity = capacity
        self._seen_at: OrderedDict[UUID, float] = OrderedDict()

    def includes(self, user_id: UUID) -> bool:
        seen_at = self._seen_at.get(user_id)
        return seen_at is not None and self._clock() - seen_at < CONFIRMATION_SECONDS

    def remember(self, user_id: UUID) -> None:
        self._seen_at[user_id] = self._clock()
        self._seen_at.move_to_end(user_id)
        while len(self._seen_at) > self._capacity:
            self._seen_at.popitem(last=False)

    def forget(self, user_id: UUID) -> None:
        self._seen_at.pop(user_id, None)


class TradingGate:
    """Applies the age rule for one signed-in person."""

    def __init__(
        self,
        *,
        profiles: ProfileRepository,
        checks: IdentityCheckRepository,
        identity_mode: IdentityMode | None,
        confirmations: RecentConfirmations,
        born: BirthDate | None,
        clock: Clock = utc_now,
    ) -> None:
        self._profiles = profiles
        self._checks = checks
        self._identity_mode = identity_mode
        self._confirmations = confirmations
        self._born = born
        self._clock = clock
        self._rule = TradingAgeRule()

    async def ensure_can_trade(self, user_id: UUID) -> None:
        """Check everything that Garderobe knows about the person's age."""
        await asyncio.gather(self.ensure_confirmed(user_id), self._ensure_no_finding(user_id))

    async def ensure_profile_can_trade(self, profile: LocalProfile) -> None:
        """Check a profile that the caller has already read."""
        self._ensure_profile_confirmed(profile)
        await self._ensure_no_finding(profile.user_id)

    async def ensure_confirmed(self, user_id: UUID) -> None:
        """Check the person's own answers, which is all that a new ID check needs.

        Someone whose last check found them to be under 18 must be able to try again.
        """
        self._rule.ensure_old_enough(self._born, adelaide_date(self._clock()))
        if not self._confirmations.includes(user_id):
            self._ensure_profile_confirmed(await self._profiles.own(user_id))

    def _ensure_profile_confirmed(self, profile: LocalProfile) -> None:
        if profile.age is AgeAnswer.CONFIRMED:
            self._confirmations.remember(profile.user_id)
        else:
            self._confirmations.forget(profile.user_id)
        self._rule.ensure_can_trade(profile.age, self._born, adelaide_date(self._clock()))

    async def _ensure_no_finding(self, user_id: UUID) -> None:
        """Ask every time, because the outcome can reach another instance of this service."""
        mode = self._identity_mode
        if mode and await self._checks.found_under_18(user_id, mode):
            raise AgeRestrictedError

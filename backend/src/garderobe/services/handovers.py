"""Arranging, answering and confirming a handover."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from garderobe.domain.errors import NotFoundError
from garderobe.domain.handover import Handover, HandoverPlan, HandoverState, PaymentMethod
from garderobe.domain.money import Money
from garderobe.repositories.protocols import HandoverRepository, ListingRepository, ThreadRepository
from garderobe.services.refusals import ensure_listing_available, explained_by
from garderobe.services.trading import Clock, TradingGate, utc_now


@dataclass(frozen=True, slots=True)
class HandoverSketch:
    """What somebody typed for a meeting, before any of it has been checked."""

    place_name: str
    place_suburb: str
    place_note: str | None
    at: datetime

    def checked(self, now: datetime) -> HandoverPlan:
        return HandoverPlan.compose(
            place_name=self.place_name,
            place_suburb=self.place_suburb,
            place_note=self.place_note,
            at=self.at,
            now=now,
        )


class HandoverService:
    def __init__(
        self,
        *,
        handovers: HandoverRepository,
        threads: ThreadRepository,
        listings: ListingRepository,
        gate: TradingGate,
        clock: Clock = utc_now,
    ) -> None:
        self._handovers = handovers
        self._threads = threads
        self._listings = listings
        self._gate = gate
        self._clock = clock

    async def propose(self, user_id: UUID, thread_id: UUID, sketch: HandoverSketch) -> UUID:
        plan = sketch.checked(self._clock())
        await self._gate.ensure_can_trade(user_id)

        async def explain() -> None:
            thread = await self._threads.find(thread_id)
            if thread is None:
                raise NotFoundError("That conversation could not be found.")
            thread.ensure_open_for(user_id)
            current = (await self._handovers.plans_for(thread_id)).current
            if current:
                current.ensure_can_be_replaced()
            await ensure_listing_available(self._listings, thread)

        async with explained_by(explain):
            return await self._handovers.propose(thread_id, plan)

    async def reschedule(self, user_id: UUID, handover_id: UUID, sketch: HandoverSketch) -> UUID:
        """Suggest another time for a plan, without giving up one that was agreed."""
        plan = sketch.checked(self._clock())
        await self._gate.ensure_can_trade(user_id)

        async def explain() -> None:
            handover = await self._find(handover_id)
            plans = await self._handovers.plans_for(handover.thread_id)
            handover.ensure_can_be_rescheduled_by(user_id, plans.suggestion)
            await self._ensure_still_dealing(user_id, handover)

        async with explained_by(explain):
            return await self._handovers.reschedule(handover_id, plan)

    async def agree(self, user_id: UUID, handover_id: UUID) -> None:
        await self._gate.ensure_can_trade(user_id)
        now = self._clock()
        async with explained_by(
            self._rule(user_id, handover_id, lambda it: it.agree(user_id, now))
        ):
            await self._handovers.agree(handover_id)

    async def decline(self, user_id: UUID, handover_id: UUID) -> None:
        async with explained_by(self._rule(user_id, handover_id, lambda it: it.decline(user_id))):
            await self._handovers.decline(handover_id)

    async def cancel(self, user_id: UUID, handover_id: UUID) -> None:
        async with explained_by(self._rule(user_id, handover_id, lambda it: it.cancel(user_id))):
            await self._handovers.cancel(handover_id)

    async def report_no_show(self, user_id: UUID, handover_id: UUID) -> None:
        now = self._clock()
        async with explained_by(
            self._rule(user_id, handover_id, lambda it: it.report_no_show(user_id, now))
        ):
            await self._handovers.report_no_show(handover_id)

    async def confirm(
        self,
        user_id: UUID,
        handover_id: UUID,
        method: PaymentMethod | None,
        paid: Money | None,
    ) -> HandoverState:
        await self._gate.ensure_can_trade(user_id)
        now = self._clock()
        rule = self._rule(user_id, handover_id, lambda it: it.confirm(user_id, now, method, paid))
        async with explained_by(rule):
            return await self._handovers.confirm(handover_id, method, paid)

    def _rule(
        self, user_id: UUID, handover_id: UUID, transition: Callable[[Handover], Handover]
    ) -> Callable[[], Awaitable[None]]:
        async def explain() -> None:
            handover = await self._find(handover_id)
            transition(handover)
            await self._ensure_still_dealing(user_id, handover)

        return explain

    async def _find(self, handover_id: UUID) -> Handover:
        handover = await self._handovers.find(handover_id)
        if handover is None:
            raise NotFoundError("That handover could not be found.")
        return handover

    async def _ensure_still_dealing(self, user_id: UUID, handover: Handover) -> None:
        thread = await self._threads.find(handover.thread_id)
        if thread:
            thread.ensure_open_for(user_id)
            await ensure_listing_available(self._listings, thread)

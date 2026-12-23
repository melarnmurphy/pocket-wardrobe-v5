"""Conversations and the offers made inside them."""

from __future__ import annotations

import asyncio
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from uuid import UUID

from garderobe.domain.errors import NotFoundError
from garderobe.domain.handover import HandoverPlans
from garderobe.domain.money import Money
from garderobe.domain.offer import Offer, OfferResponse
from garderobe.domain.people import PublicSeller
from garderobe.domain.photos import PhotoPath
from garderobe.domain.thread import Message, Note, SalePrices, Thread, ThreadSummary
from garderobe.repositories.protocols import (
    HandoverRepository,
    ListingRepository,
    PhotoSigner,
    ProfileRepository,
    ThreadRepository,
)
from garderobe.services.refusals import ensure_listing_available, explained_by
from garderobe.services.trading import TradingGate


@dataclass(frozen=True, slots=True)
class Inbox:
    threads: Sequence[ThreadSummary]
    photo_urls: Mapping[PhotoPath, str]


@dataclass(frozen=True, slots=True)
class ConversationPage:
    thread: Thread
    summary: ThreadSummary
    counterpart: PublicSeller | None
    messages: Sequence[Message]
    plans: HandoverPlans
    photo_url: str | None
    prices: SalePrices
    can_release: bool


class ConversationService:
    def __init__(
        self,
        *,
        threads: ThreadRepository,
        handovers: HandoverRepository,
        listings: ListingRepository,
        profiles: ProfileRepository,
        photos: PhotoSigner,
        gate: TradingGate,
    ) -> None:
        self._threads = threads
        self._handovers = handovers
        self._listings = listings
        self._profiles = profiles
        self._photos = photos
        self._gate = gate

    async def inbox(self) -> Inbox:
        threads = await self._threads.summaries()
        photos = [thread.listing_photo for thread in threads if thread.listing_photo]
        return Inbox(threads, await self._photos.sign(photos))

    async def open(self, user_id: UUID, thread_id: UUID) -> ConversationPage:
        thread, summary, messages, plans = await asyncio.gather(
            self._threads.find(thread_id),
            self._threads.summary(thread_id),
            self._threads.messages(thread_id),
            self._handovers.plans_for(thread_id),
        )
        if thread is None or summary is None:
            raise NotFoundError("That conversation could not be found.")
        photo = summary.listing_photo
        counterpart, details, signed = await asyncio.gather(
            self._profiles.public_seller(thread.counterpart_of(user_id)),
            self._listings.private_details(thread.listing_id),
            self._photos.sign([photo] if photo else []),
        )
        return ConversationPage(
            thread=thread,
            summary=summary,
            counterpart=counterpart,
            messages=messages,
            plans=plans,
            photo_url=signed.get(photo) if photo else None,
            prices=thread.prices_from(details),
            can_release=thread.can_be_released_by(user_id, plans.current),
        )

    async def start(
        self,
        user_id: UUID,
        listing_id: UUID,
        message: str | None,
        *,
        offer: Money | None = None,
        key: UUID | None = None,
    ) -> UUID:
        """Write to a seller, where an offer arrives with the conversation or not at all."""
        note = Note.compose(message, offer)
        await self._gate.ensure_can_trade(user_id)

        async def explain() -> None:
            existing = await self._threads.find_as_buyer(listing_id, user_id)
            if offer and existing:
                await self._ensure_can_deal(user_id, existing)
            listing = await self._listings.find(listing_id)
            if listing is None:
                raise NotFoundError("This listing is no longer available.")
            listing.ensure_can_be_messaged_by(user_id)

        async with explained_by(explain):
            return await self._threads.start(listing_id, note, key)

    async def send(
        self, user_id: UUID, thread_id: UUID, message: str, *, key: UUID | None = None
    ) -> UUID:
        note = Note.compose(message)
        await self._gate.ensure_can_trade(user_id)

        async def explain() -> None:
            (await self._thread(thread_id)).ensure_can_receive_message_from(user_id)

        async with explained_by(explain):
            return await self._threads.post(thread_id, note, key)

    async def mark_read(self, thread_id: UUID) -> int:
        return await self._threads.mark_read(thread_id)

    async def make_offer(
        self,
        user_id: UUID,
        thread_id: UUID,
        amount: Money,
        message: str | None,
        *,
        key: UUID | None = None,
    ) -> UUID:
        note = Note.compose(message, amount)
        await self._gate.ensure_can_trade(user_id)
        async with explained_by(lambda: self._ensure_can_deal(user_id, thread_id)):
            return await self._threads.post(thread_id, note, key)

    async def respond_to_offer(
        self, user_id: UUID, message_id: UUID, response: OfferResponse
    ) -> None:
        # Declining stays open to everybody, because it is a way to say no.
        if response is OfferResponse.ACCEPT:
            await self._gate.ensure_can_trade(user_id)

        async def explain() -> None:
            offer = await self._offer(message_id)
            offer.respond(user_id, response)
            await self._ensure_can_deal(user_id, offer.thread_id)

        async with explained_by(explain):
            await self._threads.respond_to_offer(message_id, response)

    async def withdraw_offer(self, user_id: UUID, message_id: UUID) -> None:
        async def explain() -> None:
            (await self._offer(message_id)).withdraw(user_id)

        async with explained_by(explain):
            await self._threads.withdraw_offer(message_id)

    async def release(self, user_id: UUID, thread_id: UUID) -> None:
        """End a reservation. Everybody can do this, because it is a way to walk away."""

        async def explain() -> None:
            thread, plans = await asyncio.gather(
                self._thread(thread_id), self._handovers.plans_for(thread_id)
            )
            thread.ensure_can_be_released_by(user_id, plans.current)

        async with explained_by(explain):
            await self._threads.release(thread_id)

    async def _offer(self, message_id: UUID) -> Offer:
        offer = await self._threads.find_offer(message_id)
        if offer is None:
            raise NotFoundError("That offer could not be found.")
        return offer

    async def _thread(self, thread_id: UUID) -> Thread:
        thread = await self._threads.find(thread_id)
        if thread is None:
            raise NotFoundError("That conversation could not be found.")
        return thread

    async def _ensure_can_deal(self, user_id: UUID, thread_id: UUID) -> None:
        thread = await self._thread(thread_id)
        thread.ensure_open_for(user_id)
        await ensure_listing_available(self._listings, thread)

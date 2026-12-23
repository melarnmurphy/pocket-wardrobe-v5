"""What the services need from outside. Services never see Supabase, Stripe or HTTP."""

from __future__ import annotations

from collections.abc import Iterable, Mapping, Sequence
from typing import Protocol
from uuid import UUID

from garderobe.domain.garment import Garment
from garderobe.domain.handover import (
    Handover,
    HandoverPlan,
    HandoverPlans,
    HandoverState,
    PaymentMethod,
)
from garderobe.domain.identity import IdentityMode, IdentitySession, StoredCheck
from garderobe.domain.listing import (
    Listing,
    ListingChanges,
    ListingStatus,
    NewListing,
    PrivateDetails,
    Shelf,
)
from garderobe.domain.money import Money
from garderobe.domain.nearby import NearbyMatches, NearbySearch
from garderobe.domain.offer import Offer, OfferResponse
from garderobe.domain.people import BlockedPerson, LocalProfile, PublicSeller
from garderobe.domain.photos import PhotoPath
from garderobe.domain.pricing import Comparable
from garderobe.domain.suburbs import Suburb
from garderobe.domain.thread import Message, Note, Thread, ThreadSummary


class GarmentRepository(Protocol):
    async def find_owned(self, garment_id: UUID, owner_id: UUID) -> Garment | None: ...

    async def mark_listed(self, garment_id: UUID, owner_id: UUID) -> None: ...


class ProfileRepository(Protocol):
    async def own(self, user_id: UUID) -> LocalProfile: ...

    async def settle_in(self, user_id: UUID, suburb: Suburb) -> None:
        """Save the person's suburb with its centre, creating the profile when needed."""
        ...

    async def public_seller(self, user_id: UUID) -> PublicSeller | None: ...


class IdentityCheckRepository(Protocol):
    async def own(self, user_id: UUID) -> StoredCheck | None: ...

    async def begin(self, reference: str, mode: IdentityMode, consent_version: str) -> None:
        """Record a pending check for the signed-in person. This can never record a pass."""
        ...

    async def remove(self) -> None:
        """Delete the signed-in person's check, unless it found them to be under 18."""
        ...

    async def found_under_18(self, user_id: UUID, mode: IdentityMode) -> bool:
        """Say whether a document showed that the person is under 18, with no pass since."""
        ...


class IdentityProvider(Protocol):
    """A company that checks an ID and a selfie, neither of which Garderobe ever receives."""

    mode: IdentityMode

    async def create(self, person_id: UUID, *, idempotency_key: str) -> IdentitySession: ...

    async def find(self, reference: str) -> IdentitySession | None:
        """Read a session with a fresh address and without a birth date."""
        ...

    async def result(self, reference: str) -> IdentitySession | None:
        """Read a session with the birth date that the document showed."""
        ...

    async def redact(self, reference: str) -> None:
        """Erase what the provider collected, which also closes a session that is still open."""
        ...

    def read_event(self, payload: bytes, signature: str) -> str | None:
        """Verify a message, then return its session's reference when the message matters."""
        ...

    async def close(self) -> None: ...


class ListingRepository(Protocol):
    async def find(self, listing_id: UUID) -> Listing | None: ...

    async def private_details(self, listing_id: UUID) -> PrivateDetails | None:
        """Return what this person may know, or nothing when they cannot see the listing."""
        ...

    async def nearby(self, centre: Suburb, search: NearbySearch) -> NearbyMatches: ...

    async def create(self, listing: NewListing, seller_id: UUID) -> UUID: ...

    async def edit(self, listing_id: UUID, changes: ListingChanges) -> None:
        """Change a listing that is live, and refuse as a conflict when it no longer is."""
        ...

    async def own(self, statuses: Sequence[ListingStatus], limit: int, offset: int) -> Shelf:
        """Return the signed-in person's listings, newest first. No statuses means all."""
        ...

    async def withdraw(self, listing_id: UUID) -> None: ...

    async def record_view(self, listing_id: UUID) -> None: ...

    async def report(self, listing_id: UUID, reporter_id: UUID, reason: str) -> None: ...


class ThreadRepository(Protocol):
    async def summaries(self) -> Sequence[ThreadSummary]: ...

    async def summary(self, thread_id: UUID) -> ThreadSummary | None: ...

    async def find(self, thread_id: UUID) -> Thread | None: ...

    async def find_as_buyer(self, listing_id: UUID, buyer_id: UUID) -> UUID | None: ...

    async def messages(self, thread_id: UUID) -> Sequence[Message]: ...

    async def start(self, listing_id: UUID, note: Note, key: UUID | None) -> UUID:
        """Open the conversation with its first message or offer, both or neither.

        A repeated key returns the first result, here and in `post`.
        """
        ...

    async def post(self, thread_id: UUID, note: Note, key: UUID | None) -> UUID: ...

    async def mark_read(self, thread_id: UUID) -> int: ...

    async def find_offer(self, message_id: UUID) -> Offer | None: ...

    async def respond_to_offer(self, message_id: UUID, response: OfferResponse) -> None: ...

    async def withdraw_offer(self, message_id: UUID) -> None: ...

    async def release(self, thread_id: UUID) -> None: ...


class HandoverRepository(Protocol):
    async def find(self, handover_id: UUID) -> Handover | None: ...

    async def plans_for(self, thread_id: UUID) -> HandoverPlans: ...

    async def propose(self, thread_id: UUID, plan: HandoverPlan) -> UUID: ...

    async def reschedule(self, handover_id: UUID, plan: HandoverPlan) -> UUID:
        """Suggest another plan, while an agreed one stands until the other person agrees."""
        ...

    async def agree(self, handover_id: UUID) -> None: ...

    async def decline(self, handover_id: UUID) -> None: ...

    async def cancel(self, handover_id: UUID) -> None: ...

    async def report_no_show(self, handover_id: UUID) -> None: ...

    async def confirm(
        self, handover_id: UUID, method: PaymentMethod | None, paid: Money | None
    ) -> HandoverState: ...


class ComparableRepository(Protocol):
    async def similar_to(self, garment: Garment) -> Sequence[Comparable]: ...


class BlockRepository(Protocol):
    async def blocked_by(self, user_id: UUID) -> Sequence[BlockedPerson]: ...

    async def block(self, user_id: UUID) -> None: ...

    async def unblock(self, user_id: UUID) -> None: ...


class PhotoSigner(Protocol):
    async def sign(self, photos: Iterable[PhotoPath]) -> Mapping[PhotoPath, str]:
        """Return a temporary address for each photo that could be signed."""
        ...

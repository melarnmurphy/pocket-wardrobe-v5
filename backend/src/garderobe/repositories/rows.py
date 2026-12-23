"""The shape of each row that Supabase returns, with its translation to the domain."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import ClassVar
from uuid import UUID

from pydantic import BaseModel, Field

from garderobe.domain.age import AgeAnswer
from garderobe.domain.garment import Garment, GarmentImage
from garderobe.domain.handover import Handover, HandoverState, PaymentMethod
from garderobe.domain.identity import CheckStatus, FailureReason, IdentityMode, StoredCheck
from garderobe.domain.listing import (
    Condition,
    Listing,
    ListingStatus,
    OwnListing,
    PrivateDetails,
    Shelf,
)
from garderobe.domain.money import Money
from garderobe.domain.nearby import NearbyListing, NearbyMatches
from garderobe.domain.offer import Offer, OfferState
from garderobe.domain.people import BlockedPerson, IdentityBadge, LocalProfile, PublicSeller
from garderobe.domain.photos import PhotoPath
from garderobe.domain.pricing import Comparable, ComparableKind
from garderobe.domain.thread import Message, MessageKind, Role, Thread, ThreadState, ThreadSummary


def _money(cents: int | None) -> Money | None:
    return Money(cents) if cents is not None else None


class IdRow(BaseModel):
    id: UUID


class GarmentImageRow(BaseModel):
    image_type: str
    storage_path: str


class GarmentRow(BaseModel):
    id: UUID
    user_id: UUID
    title: str | None
    brand: str | None
    category: str
    subcategory: str | None
    size: str | None
    wear_count: int
    purchase_price: Decimal | None
    purchase_currency: str | None
    archived_at: datetime | None
    deleted_at: datetime | None
    garment_images: list[GarmentImageRow] = Field(default_factory=list)

    COLUMNS: ClassVar[str] = (
        "id,user_id,title,brand,category,subcategory,size,wear_count,purchase_price,"
        "purchase_currency,archived_at,deleted_at,garment_images(image_type,storage_path)"
    )

    def to_domain(self) -> Garment:
        return Garment(
            id=self.id,
            owner_id=self.user_id,
            title=self.title,
            brand=self.brand,
            category=self.category,
            subcategory=self.subcategory,
            size=self.size,
            wear_count=self.wear_count,
            paid=self._paid(),
            is_archived=self.archived_at is not None or self.deleted_at is not None,
            images=tuple(
                GarmentImage(PhotoPath(image.storage_path), image.image_type == "cutout")
                for image in self.garment_images
            ),
        )

    def _paid(self) -> Money | None:
        """Leave out a price in another currency, which cannot sit beside Australian prices."""
        if self.purchase_price is None or (self.purchase_currency or "AUD").upper() != "AUD":
            return None
        return Money.from_decimal(self.purchase_price)


class ProfileRow(BaseModel):
    user_id: UUID
    suburb: str | None
    age_confirmed_at: datetime | None
    age_declined_at: datetime | None

    def to_domain(self) -> LocalProfile:
        return LocalProfile(self.user_id, self.suburb, self._age())

    def _age(self) -> AgeAnswer:
        """Let a decline win, in case both columns are ever set."""
        if self.age_declined_at is not None:
            return AgeAnswer.DECLINED
        return AgeAnswer.CONFIRMED if self.age_confirmed_at else AgeAnswer.UNANSWERED


class PublicSellerRow(BaseModel):
    user_id: UUID
    local_name: str | None
    suburb: str | None
    completed_handovers: int
    no_shows: int
    member_since: date | None
    id_check_mode: IdentityMode | None = None
    id_checked_on: date | None = None

    def to_domain(self, running_mode: IdentityMode | None) -> PublicSeller:
        """Keep the badge only in the running mode, so a test check never looks real."""
        badge = (
            IdentityBadge(self.id_check_mode, self.id_checked_on)
            if self.id_check_mode and self.id_check_mode is running_mode and self.id_checked_on
            else None
        )
        return PublicSeller(
            self.user_id,
            self.local_name,
            self.suburb,
            self.completed_handovers,
            self.no_shows,
            self.member_since,
            badge,
        )


class IdentityCheckRow(BaseModel):
    COLUMNS: ClassVar[str] = (
        "provider_reference,mode,status,failure_reason,consent_version,decided_at"
    )

    provider_reference: str
    mode: IdentityMode
    status: CheckStatus
    failure_reason: FailureReason | None
    consent_version: str
    decided_at: datetime | None

    def to_domain(self) -> StoredCheck:
        return StoredCheck(
            self.provider_reference,
            self.mode,
            self.status,
            self.failure_reason,
            self.consent_version,
            self.decided_at,
        )


class ListingRow(BaseModel):
    """Names only the columns that a signed-in person may select.

    The point, the agreed price, the sold price and the wear count are not among them.
    `nearby_listings` is a function, so it can return the wear count when it may be seen.
    """

    id: UUID
    piece_id: UUID | None
    seller_id: UUID
    status: ListingStatus
    ask_cents: int
    currency: str
    negotiable: bool
    title: str | None
    brand: str | None
    condition: Condition | None
    description: str
    category: str
    subcategory: str | None
    size: str | None
    suburb: str
    photo_uris: list[str]
    show_wear_count: bool
    wear_count_at_listing: int | None = None
    listed_at: datetime | None
    created_at: datetime
    reserved_for_thread_id: UUID | None = None

    COLUMNS: ClassVar[str] = (
        "id,piece_id,seller_id,status,ask_cents,currency,negotiable,title,brand,condition,"
        "description,category,subcategory,size,suburb,photo_uris,show_wear_count,"
        "listed_at,created_at,reserved_for_thread_id"
    )

    def to_domain(self) -> Listing:
        return Listing(
            id=self.id,
            piece_id=self.piece_id,
            seller_id=self.seller_id,
            status=self.status,
            ask=Money(self.ask_cents, self.currency),
            negotiable=self.negotiable,
            title=self.title or self.subcategory or self.category,
            brand=self.brand,
            condition=self.condition,
            description=self.description,
            category=self.category,
            subcategory=self.subcategory,
            size=self.size,
            suburb=self.suburb,
            photos=tuple(PhotoPath(path) for path in self.photo_uris),
            show_wear_count=self.show_wear_count,
            wear_count_at_listing=self.wear_count_at_listing,
            listed_at=self.listed_at,
            created_at=self.created_at,
            reserved_for_thread_id=self.reserved_for_thread_id,
        )


class PrivateDetailsRow(BaseModel):
    listing_id: UUID
    agreed_price_cents: int | None
    sold_for_cents: int | None
    wear_count_at_listing: int | None
    removed_after_report: bool = False
    """Absent until migration 20261223093000 has run."""

    def to_domain(self) -> PrivateDetails:
        return PrivateDetails(
            agreed_price=_money(self.agreed_price_cents),
            sold_for=_money(self.sold_for_cents),
            wear_count=self.wear_count_at_listing,
            removed_after_report=self.removed_after_report,
        )


class OwnListingRow(ListingRow):
    agreed_price_cents: int | None
    sold_for_cents: int | None
    removed_after_report: bool = False

    def to_own(self) -> OwnListing:
        return OwnListing(
            self.to_domain(),
            PrivateDetails(
                agreed_price=_money(self.agreed_price_cents),
                sold_for=_money(self.sold_for_cents),
                wear_count=self.wear_count_at_listing,
                removed_after_report=self.removed_after_report,
            ),
        )


class ShelfRow(BaseModel):
    listings: list[OwnListingRow]
    total: int

    def to_domain(self, offset: int) -> Shelf:
        return Shelf(tuple(row.to_own() for row in self.listings), self.total, offset)


class NearbyRow(ListingRow):
    distance_km: float

    def to_nearby(self) -> NearbyListing:
        return NearbyListing(self.to_domain(), self.distance_km)


class SuburbCountRow(BaseModel):
    suburb: str
    count: int


class NearbyPageRow(BaseModel):
    listings: list[NearbyRow]
    total: int
    suburbs: list[SuburbCountRow]

    def to_domain(self) -> NearbyMatches:
        return NearbyMatches(
            listings=tuple(row.to_nearby() for row in self.listings),
            total=self.total,
            by_suburb={row.suburb: row.count for row in self.suburbs},
        )


class ThreadListingRow(BaseModel):
    reserved_for_thread_id: UUID | None


class ThreadRow(BaseModel):
    id: UUID
    listing_id: UUID
    buyer_id: UUID
    seller_id: UUID
    state: ThreadState
    last_message_at: datetime
    created_at: datetime
    listing: ThreadListingRow | None = None

    # The column name picks one of the two relationships between these tables.
    COLUMNS: ClassVar[str] = (
        "id,listing_id,buyer_id,seller_id,state,last_message_at,created_at,"
        "listing:local_listings!listing_id(reserved_for_thread_id)"
    )

    def to_domain(self) -> Thread:
        return Thread(
            self.id,
            self.listing_id,
            self.buyer_id,
            self.seller_id,
            self.state,
            self.last_message_at,
            self.created_at,
            holds_piece=self.listing is not None and self.listing.reserved_for_thread_id == self.id,
        )


class ThreadSummaryRow(BaseModel):
    id: UUID
    listing_id: UUID
    listing_title: str | None
    listing_photo: str | None
    listing_status: ListingStatus
    ask_cents: int
    state: ThreadState
    counterpart_id: UUID
    counterpart_name: str | None
    my_role: Role
    last_message_body: str | None
    last_message_at: datetime | None
    unread_count: int

    def to_domain(self) -> ThreadSummary:
        return ThreadSummary(
            id=self.id,
            listing_id=self.listing_id,
            listing_title=self.listing_title,
            listing_photo=PhotoPath(self.listing_photo) if self.listing_photo else None,
            listing_status=self.listing_status,
            ask=Money(self.ask_cents),
            state=self.state,
            counterpart_id=self.counterpart_id,
            counterpart_name=self.counterpart_name,
            my_role=self.my_role,
            last_message_body=self.last_message_body,
            last_message_at=self.last_message_at,
            unread_count=self.unread_count,
        )


class MessageRow(BaseModel):
    id: UUID
    thread_id: UUID
    sender_id: UUID
    kind: MessageKind
    body: str
    offer_cents: int | None
    offer_status: OfferState | None
    sent_at: datetime
    read_at: datetime | None

    COLUMNS: ClassVar[str] = (
        "id,thread_id,sender_id,kind,body,offer_cents,offer_status,sent_at,read_at"
    )

    def to_domain(self) -> Message:
        """Show an offer state only on offers, because the column has a default on every row."""
        is_offer = self.kind is MessageKind.OFFER and self.offer_cents is not None
        return Message(
            id=self.id,
            thread_id=self.thread_id,
            sender_id=self.sender_id,
            kind=self.kind,
            body=self.body,
            offer_amount=Money(self.offer_cents or 0) if is_offer else None,
            offer_state=(self.offer_status or OfferState.PENDING) if is_offer else None,
            sent_at=self.sent_at,
            read_at=self.read_at,
        )

    def to_offer(self) -> Offer | None:
        message = self.to_domain()
        if message.offer_amount is None or message.offer_state is None:
            return None
        return Offer(
            self.id, self.thread_id, self.sender_id, message.offer_amount, message.offer_state
        )


class HandoverParticipants(BaseModel):
    buyer_id: UUID
    seller_id: UUID


class HandoverRow(BaseModel):
    id: UUID
    thread_id: UUID
    place_name: str
    place_suburb: str
    place_note: str | None
    at: datetime
    proposed_by: UUID
    state: HandoverState
    payment_method: PaymentMethod | None
    paid_cents: int | None
    completed_at: datetime | None
    seller_confirmed: bool
    buyer_confirmed: bool
    no_show_by: UUID | None
    threads: HandoverParticipants

    COLUMNS: ClassVar[str] = (
        "id,thread_id,place_name,place_suburb,place_note,at,proposed_by,state,payment_method,"
        "paid_cents,"
        "completed_at,seller_confirmed,buyer_confirmed,no_show_by,"
        "threads!inner(buyer_id,seller_id)"
    )

    def to_domain(self) -> Handover:
        return Handover(
            id=self.id,
            thread_id=self.thread_id,
            buyer_id=self.threads.buyer_id,
            seller_id=self.threads.seller_id,
            proposed_by=self.proposed_by,
            place_name=self.place_name,
            place_suburb=self.place_suburb,
            place_note=self.place_note,
            at=self.at,
            state=self.state,
            buyer_confirmed=self.buyer_confirmed,
            seller_confirmed=self.seller_confirmed,
            payment_method=self.payment_method,
            paid=_money(self.paid_cents),
            completed_at=self.completed_at,
            no_show_by=self.no_show_by,
        )


class ComparableRow(BaseModel):
    kind: ComparableKind
    price_cents: int
    brand: str | None
    condition: Condition | None
    listed_on: date | None

    def to_domain(self) -> Comparable:
        return Comparable(
            self.kind, Money(self.price_cents), self.brand, self.condition, self.listed_on
        )


class BlockRow(BaseModel):
    blocked_id: UUID
    created_at: datetime

    def to_domain(self, names: dict[UUID, str | None]) -> BlockedPerson:
        return BlockedPerson(self.blocked_id, names.get(self.blocked_id), self.created_at)


class BlockedNameRow(BaseModel):
    user_id: UUID
    local_name: str | None

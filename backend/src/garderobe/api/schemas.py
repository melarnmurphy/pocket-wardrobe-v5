"""Request and response bodies, in snake case as the HTTP contract requires."""

from __future__ import annotations

from collections.abc import Mapping
from datetime import date, datetime
from typing import Annotated, Any, ClassVar, Self
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from garderobe.domain.handover import Handover, HandoverState, PaymentMethod
from garderobe.domain.identity import CheckStatus, FailureReason, IdentityDecision, IdentityMode
from garderobe.domain.listing import (
    MAX_PHOTOS,
    Condition,
    Listing,
    ListingChanges,
    ListingRequest,
    ListingStatus,
)
from garderobe.domain.money import MAX_CENTS, Money
from garderobe.domain.nearby import SuburbPin
from garderobe.domain.offer import OfferState
from garderobe.domain.people import BlockedPerson, PublicSeller
from garderobe.domain.photos import PhotoPath
from garderobe.domain.pricing import AskPosition, PriceBasis, PriceGuide
from garderobe.domain.suburbs import Suburb
from garderobe.domain.thread import Message, MessageKind, Role, ThreadState, ThreadSummary
from garderobe.services.conversations import ConversationPage, Inbox
from garderobe.services.handovers import HandoverSketch
from garderobe.services.identity import CheckSummary
from garderobe.services.listings import ListingPage, ShelfPage
from garderobe.services.nearby import NearbyPage

Cents = Annotated[int, Field(ge=0, le=MAX_CENTS, strict=True)]


class RequestBody(BaseModel):
    """Refuses unknown fields, so that a misspelt name is never silently ignored."""

    model_config = ConfigDict(extra="forbid")


class CreateListingBody(RequestBody):
    garment_id: UUID
    ask_cents: Cents
    condition: Condition
    negotiable: bool = True
    description: str = Field(default="", max_length=2000)
    size: str | None = Field(default=None, max_length=40)
    show_wear_count: bool = True
    photo_uris: list[Annotated[str, Field(max_length=500)]] = Field(
        default_factory=list, max_length=MAX_PHOTOS
    )

    def to_domain(self) -> ListingRequest:
        return ListingRequest(
            garment_id=self.garment_id,
            ask=Money.priced(self.ask_cents),
            condition=self.condition,
            negotiable=self.negotiable,
            description=self.description,
            size=self.size,
            show_wear_count=self.show_wear_count,
            photos=tuple(PhotoPath(path) for path in self.photo_uris),
        )


class EditListingBody(RequestBody):
    """Every field is optional, and only the fields that were sent will change."""

    ask_cents: Cents | None = None
    negotiable: bool | None = None
    title: str | None = Field(default=None, max_length=200)
    brand: str | None = Field(default=None, max_length=120)
    condition: Condition | None = None
    description: str | None = Field(default=None, max_length=2000)
    size: str | None = Field(default=None, max_length=40)
    show_wear_count: bool | None = None
    photo_uris: list[Annotated[str, Field(max_length=500)]] | None = Field(
        default=None, max_length=MAX_PHOTOS
    )

    CLEARABLE: ClassVar[frozenset[str]] = frozenset({"brand", "size"})

    @model_validator(mode="after")
    def refuse_nulls(self) -> Self:
        """Accept null only where it means that the seller cleared the field."""
        for name in self.model_fields_set - self.CLEARABLE:
            if getattr(self, name) is None:
                raise ValueError(f"{name} cannot be null")
        return self

    def to_domain(self) -> ListingChanges:
        sent: dict[str, Any] = {name: getattr(self, name) for name in self.model_fields_set}
        if "ask_cents" in sent:
            sent["ask"] = Money.priced(sent.pop("ask_cents"))
        if "photo_uris" in sent:
            sent["photos"] = tuple(PhotoPath(path) for path in sent.pop("photo_uris"))
        return ListingChanges(**sent)


class SuburbBody(RequestBody):
    suburb: str = Field(max_length=120)


class ReportBody(RequestBody):
    reason: str = Field(max_length=500)


class StartThreadBody(RequestBody):
    """The message is needed unless there is an offer, when it becomes the offer's note."""

    listing_id: UUID
    message: str | None = Field(default=None, max_length=2000)
    offer_cents: Cents | None = None
    idempotency_key: UUID | None = None


class MessageBody(RequestBody):
    body: str = Field(max_length=2000)
    idempotency_key: UUID | None = None


class OfferBody(RequestBody):
    offer_cents: Cents
    body: str | None = Field(default=None, max_length=2000)
    idempotency_key: UUID | None = None


class HandoverBody(RequestBody):
    place_name: str = Field(max_length=160)
    place_suburb: str = Field(max_length=120)
    place_note: str | None = Field(default=None, max_length=500)
    at: AwareDatetime

    def to_sketch(self) -> HandoverSketch:
        return HandoverSketch(self.place_name, self.place_suburb, self.place_note, self.at)


class ConfirmBody(RequestBody):
    payment_method: PaymentMethod | None = None
    paid_cents: Cents | None = None


class CreatedOut(BaseModel):
    id: UUID


class CountOut(BaseModel):
    count: int


class HandoverStateOut(BaseModel):
    state: HandoverState


class SuburbOut(BaseModel):
    name: str
    postcode: str
    lat: float
    lng: float

    @classmethod
    def of(cls, suburb: Suburb) -> SuburbOut:
        return cls(name=suburb.name, postcode=suburb.postcode, lat=suburb.lat, lng=suburb.lng)


class SuburbPinOut(BaseModel):
    name: str
    lat: float
    lng: float
    count: int

    @classmethod
    def of(cls, pin: SuburbPin) -> SuburbPinOut:
        return cls(name=pin.suburb.name, lat=pin.suburb.lat, lng=pin.suburb.lng, count=pin.count)


class CentreOut(BaseModel):
    suburb: str
    lat: float
    lng: float


class ListingOut(BaseModel):
    id: UUID
    piece_id: UUID | None
    seller_id: UUID
    status: ListingStatus
    ask_cents: int
    currency: str
    negotiable: bool
    title: str
    brand: str | None
    condition: Condition | None
    description: str
    category: str
    subcategory: str | None
    size: str | None
    suburb: str
    wear_count: int | None
    photo_urls: list[str]
    listed_at: datetime | None

    @classmethod
    def of(cls, listing: Listing, viewer_id: UUID, photo_urls: list[str]) -> ListingOut:
        return cls(
            id=listing.id,
            piece_id=listing.piece_id,
            seller_id=listing.seller_id,
            status=listing.status,
            ask_cents=listing.ask.cents,
            currency=listing.ask.currency,
            negotiable=listing.negotiable,
            title=listing.title,
            brand=listing.brand,
            condition=listing.condition,
            description=listing.description,
            category=listing.category,
            subcategory=listing.subcategory,
            size=listing.size,
            suburb=listing.suburb,
            wear_count=listing.visible_wear_count(viewer_id),
            photo_urls=photo_urls,
            listed_at=listing.listed_at,
        )


class NearbyListingOut(ListingOut):
    distance_km: float


class NearbyOut(BaseModel):
    listings: list[NearbyListingOut]
    suburbs: list[SuburbPinOut]
    centre: CentreOut | None
    radius_km: int
    total: int
    next_offset: int | None

    @classmethod
    def of(cls, page: NearbyPage, viewer_id: UUID) -> NearbyOut:
        result, centre = page.result, page.result.centre
        return cls(
            listings=[
                NearbyListingOut(
                    **ListingOut.of(
                        item.listing, viewer_id, _urls(item.listing.photos, page.photo_urls)
                    ).model_dump(),
                    distance_km=item.distance_km,
                )
                for item in result.listings
            ],
            suburbs=[SuburbPinOut.of(pin) for pin in result.pins],
            centre=CentreOut(suburb=centre.name, lat=centre.lat, lng=centre.lng)
            if centre
            else None,
            radius_km=result.radius_km,
            total=result.total,
            next_offset=result.next_offset,
        )


class OwnListingOut(ListingOut):
    """The added values are for the seller only, and only this route returns them in a list."""

    agreed_price_cents: int | None
    sold_for_cents: int | None
    removed_after_report: bool


class ShelfOut(BaseModel):
    listings: list[OwnListingOut]
    total: int
    next_offset: int | None

    @classmethod
    def of(cls, page: ShelfPage) -> ShelfOut:
        return cls(
            listings=[
                OwnListingOut(
                    **ListingOut.of(
                        item.listing,
                        item.listing.seller_id,
                        _urls(item.listing.photos, page.photo_urls),
                    ).model_dump(),
                    agreed_price_cents=_cents(item.details.agreed_price),
                    sold_for_cents=_cents(item.details.sold_for),
                    removed_after_report=item.details.removed_after_report,
                )
                for item in page.shelf.listings
            ],
            total=page.shelf.total,
            next_offset=page.shelf.next_offset,
        )


class SellerOut(BaseModel):
    user_id: UUID
    local_name: str | None
    suburb: str | None
    completed_handovers: int
    no_shows: int
    member_since: date | None
    id_checked_on: date | None
    id_check_mode: IdentityMode | None

    @classmethod
    def of(cls, seller: PublicSeller) -> SellerOut:
        return cls(
            user_id=seller.user_id,
            local_name=seller.local_name,
            suburb=seller.suburb,
            completed_handovers=seller.completed_handovers,
            no_shows=seller.no_shows,
            member_since=seller.member_since,
            id_checked_on=seller.id_check.checked_on if seller.id_check else None,
            id_check_mode=seller.id_check.mode if seller.id_check else None,
        )


class EditablePhotoOut(BaseModel):
    uri: str
    url: str | None


class ListingEditingOut(BaseModel):
    """What an edit form needs beyond the listing. The storage paths go back in a change."""

    photos: list[EditablePhotoOut]
    show_wear_count: bool


class ListingDetailOut(BaseModel):
    listing: ListingOut
    seller: SellerOut | None
    my_thread_id: UUID | None
    is_mine: bool
    removed_after_report: bool
    """Always false for anybody but the seller, who is not told who reported it."""
    editing: ListingEditingOut | None

    @classmethod
    def of(cls, page: ListingPage, viewer_id: UUID) -> ListingDetailOut:
        viewed, listing, urls = page.viewed, page.viewed.listing, page.photo_urls
        editing = ListingEditingOut(
            photos=[
                EditablePhotoOut(uri=photo.value, url=urls.get(photo)) for photo in listing.photos
            ],
            show_wear_count=listing.show_wear_count,
        )
        return cls(
            listing=ListingOut.of(listing, viewer_id, _urls(listing.photos, urls)),
            seller=SellerOut.of(page.seller) if page.seller else None,
            my_thread_id=viewed.my_thread_id,
            is_mine=viewed.is_mine,
            removed_after_report=page.removed_after_report,
            editing=editing if viewed.is_mine else None,
        )


class PriceGuideOut(BaseModel):
    basis: PriceBasis
    low_cents: int | None
    high_cents: int | None
    sample_size: int
    ask_position: AskPosition | None
    reasons: list[str]
    paid_cents: int | None
    wear_count: int
    cost_per_wear_cents: int | None

    @classmethod
    def of(cls, guide: PriceGuide) -> PriceGuideOut:
        return cls(
            basis=guide.basis,
            low_cents=guide.range.low.cents if guide.range else None,
            high_cents=guide.range.high.cents if guide.range else None,
            sample_size=guide.sample_size,
            ask_position=guide.ask_position,
            reasons=list(guide.reasons),
            paid_cents=guide.paid.cents if guide.paid else None,
            wear_count=guide.wear_count,
            cost_per_wear_cents=guide.cost_per_wear.cents if guide.cost_per_wear else None,
        )


class ThreadSummaryOut(BaseModel):
    id: UUID
    listing_id: UUID
    listing_title: str | None
    listing_photo_url: str | None
    listing_status: ListingStatus
    ask_cents: int
    state: ThreadState
    counterpart_id: UUID
    counterpart_name: str | None
    my_role: Role
    last_message_body: str | None
    last_message_at: datetime | None
    unread_count: int

    @classmethod
    def of(cls, thread: ThreadSummary, photo_url: str | None) -> ThreadSummaryOut:
        return cls(
            id=thread.id,
            listing_id=thread.listing_id,
            listing_title=thread.listing_title,
            listing_photo_url=photo_url,
            listing_status=thread.listing_status,
            ask_cents=thread.ask.cents,
            state=thread.state,
            counterpart_id=thread.counterpart_id,
            counterpart_name=thread.counterpart_name,
            my_role=thread.my_role,
            last_message_body=thread.last_message_body,
            last_message_at=thread.last_message_at,
            unread_count=thread.unread_count,
        )

    @classmethod
    def inbox(cls, inbox: Inbox) -> list[ThreadSummaryOut]:
        return [
            cls.of(
                thread,
                inbox.photo_urls.get(thread.listing_photo) if thread.listing_photo else None,
            )
            for thread in inbox.threads
        ]


class ThreadOut(BaseModel):
    id: UUID
    state: ThreadState
    my_role: Role
    is_closed: bool
    takes_messages: bool
    can_release: bool
    last_message_at: datetime
    created_at: datetime


class ThreadListingOut(BaseModel):
    """The prices are null unless this conversation holds the sale."""

    id: UUID
    title: str | None
    photo_url: str | None
    status: ListingStatus
    ask_cents: int
    agreed_price_cents: int | None
    sold_for_cents: int | None


class CounterpartOut(BaseModel):
    """The other person, whose record is null when it is not public."""

    id: UUID
    name: str | None
    suburb: str | None
    completed_handovers: int | None
    no_shows: int | None
    member_since: date | None
    id_checked_on: date | None
    id_check_mode: IdentityMode | None


class MessageOut(BaseModel):
    id: UUID
    sender_id: UUID
    is_mine: bool
    kind: MessageKind
    body: str
    offer_cents: int | None
    offer_status: OfferState | None
    sent_at: datetime
    read_at: datetime | None

    @classmethod
    def of(cls, message: Message, viewer_id: UUID) -> MessageOut:
        return cls(
            id=message.id,
            sender_id=message.sender_id,
            is_mine=message.sender_id == viewer_id,
            kind=message.kind,
            body=message.body,
            offer_cents=message.offer_amount.cents if message.offer_amount else None,
            offer_status=message.offer_state,
            sent_at=message.sent_at,
            read_at=message.read_at,
        )


class HandoverOut(BaseModel):
    id: UUID
    place_name: str
    place_suburb: str
    place_note: str | None
    at: datetime
    proposed_by: UUID
    proposed_by_me: bool
    state: HandoverState
    payment_method: PaymentMethod | None
    paid_cents: int | None
    buyer_confirmed: bool
    seller_confirmed: bool
    confirmed_by_me: bool
    completed_at: datetime | None
    no_show_by: UUID | None

    @classmethod
    def of(cls, handover: Handover, viewer_id: UUID) -> HandoverOut:
        return cls(
            id=handover.id,
            place_name=handover.place_name,
            place_suburb=handover.place_suburb,
            place_note=handover.place_note,
            at=handover.at,
            proposed_by=handover.proposed_by,
            proposed_by_me=handover.proposed_by == viewer_id,
            state=handover.state,
            payment_method=handover.payment_method,
            paid_cents=handover.paid.cents if handover.paid else None,
            buyer_confirmed=handover.buyer_confirmed,
            seller_confirmed=handover.seller_confirmed,
            confirmed_by_me=handover.has_confirmed(viewer_id),
            completed_at=handover.completed_at,
            no_show_by=handover.no_show_by,
        )


class ThreadDetailOut(BaseModel):
    thread: ThreadOut
    listing: ThreadListingOut
    counterpart: CounterpartOut
    messages: list[MessageOut]
    handover: HandoverOut | None
    suggested_handover: HandoverOut | None

    @classmethod
    def of(cls, page: ConversationPage, viewer_id: UUID) -> ThreadDetailOut:
        thread, summary, person = page.thread, page.summary, page.counterpart
        badge = person.id_check if person else None
        return cls(
            thread=ThreadOut(
                id=thread.id,
                state=thread.state,
                my_role=thread.role_of(viewer_id),
                is_closed=thread.state.is_closed,
                takes_messages=thread.state.takes_messages,
                can_release=page.can_release,
                last_message_at=thread.last_message_at,
                created_at=thread.created_at,
            ),
            listing=ThreadListingOut(
                id=summary.listing_id,
                title=summary.listing_title,
                photo_url=page.photo_url,
                status=summary.listing_status,
                ask_cents=summary.ask.cents,
                agreed_price_cents=_cents(page.prices.agreed),
                sold_for_cents=_cents(page.prices.final),
            ),
            counterpart=CounterpartOut(
                id=summary.counterpart_id,
                name=summary.counterpart_name,
                suburb=person.suburb if person else None,
                completed_handovers=person.completed_handovers if person else None,
                no_shows=person.no_shows if person else None,
                member_since=person.member_since if person else None,
                id_checked_on=badge.checked_on if badge else None,
                id_check_mode=badge.mode if badge else None,
            ),
            messages=[MessageOut.of(message, viewer_id) for message in page.messages],
            handover=_handover(page.plans.current, viewer_id),
            suggested_handover=_handover(page.plans.suggestion, viewer_id),
        )


class StartIdentityCheckBody(RequestBody):
    consent_version: str = Field(pattern=r"^[A-Za-z0-9._-]{1,40}$")


class IdentitySessionOut(BaseModel):
    url: str


class IdentityCheckOut(BaseModel):
    available: bool
    status: CheckStatus
    failure_reason: FailureReason | None
    checked_on: date | None
    mode: IdentityMode | None

    @classmethod
    def of(cls, summary: CheckSummary) -> IdentityCheckOut:
        return cls(
            available=summary.available,
            status=summary.status,
            failure_reason=summary.failure,
            checked_on=summary.checked_on,
            mode=summary.mode,
        )


class IdentityDecisionOut(BaseModel):
    user_id: UUID
    reference: str
    mode: IdentityMode
    status: CheckStatus
    failure_reason: FailureReason | None


class IdentityEventOut(BaseModel):
    """The decision is null when the message needs no action."""

    decision: IdentityDecisionOut | None

    @classmethod
    def of(cls, decision: IdentityDecision | None) -> IdentityEventOut:
        if decision is None:
            return cls(decision=None)
        return cls(
            decision=IdentityDecisionOut(
                user_id=decision.person_id,
                reference=decision.reference,
                mode=decision.mode,
                status=decision.status,
                failure_reason=decision.failure,
            )
        )


class BlockedPersonOut(BaseModel):
    user_id: UUID
    local_name: str | None
    blocked_at: datetime

    @classmethod
    def of(cls, person: BlockedPerson) -> BlockedPersonOut:
        return cls(
            user_id=person.user_id, local_name=person.local_name, blocked_at=person.blocked_at
        )


def _cents(amount: Money | None) -> int | None:
    return amount.cents if amount else None


def _handover(handover: Handover | None, viewer_id: UUID) -> HandoverOut | None:
    return HandoverOut.of(handover, viewer_id) if handover else None


def _urls(photos: tuple[PhotoPath, ...], signed: Mapping[PhotoPath, str]) -> list[str]:
    return [signed[photo] for photo in photos if photo in signed]

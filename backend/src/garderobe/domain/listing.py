"""Listings, their status rules and what each viewer may see."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, fields, replace
from datetime import datetime
from enum import Enum, StrEnum
from typing import Any
from uuid import UUID

from garderobe.domain.errors import ConflictError, ForbiddenError, InvalidError
from garderobe.domain.garment import Garment
from garderobe.domain.money import Money
from garderobe.domain.photos import PhotoPath
from garderobe.domain.suburbs import Suburb
from garderobe.domain.text import optional_text, required_text

MAX_PHOTOS = 12


class Condition(StrEnum):
    NEW_WITH_TAGS = "new with tags"
    LIKE_NEW = "like new"
    GOOD = "good"
    WORN = "worn"


class ListingStatus(StrEnum):
    DRAFT = "draft"
    LIVE = "live"
    RESERVED = "reserved"
    HANDOVER_ARRANGED = "handover arranged"
    SOLD = "sold"
    EXPIRED = "expired"
    WITHDRAWN = "withdrawn"


@dataclass(frozen=True, slots=True)
class PrivateDetails:
    """What only some viewers may know, where null means that this viewer may not."""

    agreed_price: Money | None = None
    sold_for: Money | None = None
    wear_count: int | None = None
    removed_after_report: bool = False


@dataclass(frozen=True, slots=True)
class Listing:
    id: UUID
    piece_id: UUID | None
    """Null once the seller has deleted the piece, because the listing outlives it."""
    seller_id: UUID
    status: ListingStatus
    ask: Money
    negotiable: bool
    title: str
    brand: str | None
    condition: Condition | None
    description: str
    category: str
    subcategory: str | None
    size: str | None
    suburb: str
    photos: tuple[PhotoPath, ...]
    show_wear_count: bool
    wear_count_at_listing: int | None
    """Null unless it was read for a viewer who may know it."""
    listed_at: datetime | None
    created_at: datetime
    reserved_for_thread_id: UUID | None = None

    def knowing(self, details: PrivateDetails | None) -> Listing:
        """Add the wear count that this viewer may know."""
        return replace(self, wear_count_at_listing=details.wear_count if details else None)

    def is_sold_by(self, user_id: UUID) -> bool:
        return self.seller_id == user_id

    def visible_wear_count(self, viewer_id: UUID) -> int | None:
        """Hide the wear count from buyers when the seller chose not to show it."""
        may_see = self.show_wear_count or self.is_sold_by(viewer_id)
        return self.wear_count_at_listing if may_see else None

    def ensure_can_be_messaged_by(self, user_id: UUID) -> None:
        if self.is_sold_by(user_id):
            raise ForbiddenError("You cannot message yourself about your own listing.")
        if self.status is not ListingStatus.LIVE:
            raise ConflictError("This listing is no longer available.")

    def ensure_can_be_withdrawn_by(self, user_id: UUID) -> None:
        if not self.is_sold_by(user_id):
            raise ForbiddenError("Only the seller can withdraw this listing.")
        if self.status is ListingStatus.SOLD:
            raise ConflictError("This piece has already been sold.")

    def ensure_can_be_edited_by(self, user_id: UUID) -> None:
        """Freeze the listing once somebody else is relying on what it says."""
        if not self.is_sold_by(user_id):
            raise ForbiddenError("Only the seller can edit this listing.")
        if self.status in {ListingStatus.RESERVED, ListingStatus.HANDOVER_ARRANGED}:
            raise ConflictError("This piece is being held, so its listing cannot change for now.")
        if self.status is not ListingStatus.LIVE:
            raise ConflictError("This listing is no longer on sale.")

    def ensure_available_to(self, thread_id: UUID) -> None:
        """Check that the piece is free, or is being held for this conversation."""
        if self.status is ListingStatus.LIVE:
            return
        held = {ListingStatus.RESERVED, ListingStatus.HANDOVER_ARRANGED}
        if self.status not in held:
            raise ConflictError("This listing is no longer available.")
        if self.reserved_for_thread_id != thread_id:
            raise ConflictError("This piece is being held for someone else.")

    def ensure_can_be_reported_by(self, user_id: UUID) -> None:
        if self.is_sold_by(user_id):
            raise ForbiddenError("You cannot report your own listing.")


@dataclass(frozen=True, slots=True)
class ListingRequest:
    """What the seller chose on the listing form."""

    garment_id: UUID
    ask: Money
    condition: Condition
    negotiable: bool = True
    description: str = ""
    size: str | None = None
    show_wear_count: bool = True
    photos: Sequence[PhotoPath] = ()


@dataclass(frozen=True, slots=True)
class NewListing:
    """A listing that has passed every rule and is ready to be saved."""

    request: ListingRequest
    garment: Garment
    suburb: Suburb
    photos: tuple[PhotoPath, ...]
    description: str
    size: str | None

    @classmethod
    def compose(
        cls, request: ListingRequest, garment: Garment, suburb: Suburb, seller_id: UUID
    ) -> NewListing:
        """Combine the form with the piece, using the piece's own photos when none were chosen."""
        garment.ensure_can_be_listed_by(seller_id)
        photos = tuple(request.photos) or garment.default_photos[:MAX_PHOTOS]
        return cls(
            request=request,
            garment=garment,
            suburb=suburb,
            photos=_chosen_photos(photos, seller_id),
            description=_description(request.description),
            size=_size(request.size) or garment.size,
        )


class Unset(Enum):
    """Marks a field that the seller left alone, because null can be a real choice."""

    UNSET = "unset"


UNSET = Unset.UNSET


@dataclass(frozen=True, slots=True)
class ListingChanges:
    """What a seller wants to change, which never touches the offers already made."""

    ask: Money | Unset = UNSET
    negotiable: bool | Unset = UNSET
    title: str | Unset = UNSET
    brand: str | Unset | None = UNSET
    condition: Condition | Unset = UNSET
    description: str | Unset = UNSET
    size: str | Unset | None = UNSET
    photos: tuple[PhotoPath, ...] | Unset = UNSET
    show_wear_count: bool | Unset = UNSET

    def validated_for(self, seller_id: UUID) -> ListingChanges:
        """Return the changes with tidy text, or refuse them."""
        if not self.chosen():
            raise InvalidError("Choose something to change.")
        if self.photos == ():
            raise InvalidError("Keep at least one photo on the listing.")
        return replace(
            self,
            title=self.title
            if isinstance(self.title, Unset)
            else required_text(self.title, label="The title", maximum=200),
            brand=self.brand
            if isinstance(self.brand, Unset)
            else optional_text(self.brand, label="The brand", maximum=120),
            description=self.description
            if isinstance(self.description, Unset)
            else _description(self.description),
            size=self.size if isinstance(self.size, Unset) else _size(self.size),
            photos=self.photos
            if isinstance(self.photos, Unset)
            else _chosen_photos(self.photos, seller_id),
        )

    def chosen(self) -> dict[str, Any]:
        """Return only the fields that the seller touched."""
        values = {field.name: getattr(self, field.name) for field in fields(self)}
        return {name: value for name, value in values.items() if value is not UNSET}


@dataclass(frozen=True, slots=True)
class OwnListing:
    """A listing beside the prices that its seller may know."""

    listing: Listing
    details: PrivateDetails


@dataclass(frozen=True, slots=True)
class Shelf:
    """One page of a seller's own listings, where the total covers every page."""

    listings: tuple[OwnListing, ...]
    total: int
    offset: int = 0

    @property
    def next_offset(self) -> int | None:
        end = self.offset + len(self.listings)
        return end if self.listings and end < self.total else None


def _chosen_photos(photos: Sequence[PhotoPath], seller_id: UUID) -> tuple[PhotoPath, ...]:
    chosen = tuple(dict.fromkeys(photos))
    if len(chosen) > MAX_PHOTOS:
        raise InvalidError(f"A listing can have up to {MAX_PHOTOS} photos.")
    for photo in chosen:
        photo.ensure_belongs_to(seller_id)
    return chosen


def _description(text: str) -> str:
    return optional_text(text, label="The description", maximum=2000) or ""


def _size(text: str | None) -> str | None:
    return optional_text(text, label="The size", maximum=40)

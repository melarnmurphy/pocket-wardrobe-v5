"""Builders for domain objects, so that each test states only what matters to it."""

from dataclasses import replace
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from garderobe.domain.garment import Garment, GarmentImage
from garderobe.domain.handover import Handover
from garderobe.domain.listing import Condition, Listing, ListingStatus
from garderobe.domain.money import Money
from garderobe.domain.photos import PhotoPath
from garderobe.domain.thread import Thread, ThreadState

SELLER = UUID("00000000-0000-4000-8000-000000000001")
BUYER = UUID("00000000-0000-4000-8000-000000000002")
OTHER_BUYER = UUID("00000000-0000-4000-8000-000000000003")
GARMENT = UUID("00000000-0000-4000-8000-000000000010")
LISTING = UUID("00000000-0000-4000-8000-000000000020")
THREAD = UUID("00000000-0000-4000-8000-000000000030")
OTHER_THREAD = UUID("00000000-0000-4000-8000-000000000031")
HANDOVER = UUID("00000000-0000-4000-8000-000000000040")
OFFER = UUID("00000000-0000-4000-8000-000000000050")
NOW = datetime(2026, 12, 23, 9, 0, tzinfo=UTC)


def a_garment(**changes: Any) -> Garment:
    garment = Garment(
        id=GARMENT,
        owner_id=SELLER,
        title="Linen blazer",
        brand="Country Road",
        category="outerwear",
        subcategory="blazer",
        size="10",
        wear_count=4,
        paid=Money(20_000),
        images=(
            GarmentImage(PhotoPath(f"{SELLER}/a.jpg")),
            GarmentImage(PhotoPath(f"{SELLER}/draft-crops/s/b.jpg"), is_cutout=True),
        ),
    )
    return replace(garment, **changes)


def a_listing(**changes: Any) -> Listing:
    listing = Listing(
        id=LISTING,
        piece_id=GARMENT,
        seller_id=SELLER,
        status=ListingStatus.LIVE,
        ask=Money(6_000),
        negotiable=True,
        title="Linen blazer",
        brand="Country Road",
        condition=Condition.GOOD,
        description="Worn a few times.",
        category="outerwear",
        subcategory="blazer",
        size="10",
        suburb="Norwood",
        photos=(PhotoPath(f"{SELLER}/a.jpg"),),
        show_wear_count=True,
        wear_count_at_listing=4,
        listed_at=NOW,
        created_at=NOW,
    )
    return replace(listing, **changes)


def a_thread(**changes: Any) -> Thread:
    thread = Thread(
        id=THREAD,
        listing_id=LISTING,
        buyer_id=BUYER,
        seller_id=SELLER,
        state=ThreadState.OPEN,
        last_message_at=NOW,
        created_at=NOW,
    )
    return replace(thread, **changes)


def a_handover(**changes: Any) -> Handover:
    """A handover that the buyer proposed for tomorrow."""
    handover = Handover(
        id=HANDOVER,
        thread_id=THREAD,
        buyer_id=BUYER,
        seller_id=SELLER,
        proposed_by=BUYER,
        place_name="Norwood Town Hall",
        place_suburb="Norwood",
        place_note=None,
        at=NOW + timedelta(days=1),
    )
    return replace(handover, **changes)

"""Supabase implementations of the repository protocols."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Iterable, Mapping, Sequence
from datetime import UTC, datetime
from enum import StrEnum
from typing import Any
from uuid import UUID

from pydantic import TypeAdapter

from garderobe.domain.errors import ConflictError, DomainError, NotFoundError
from garderobe.domain.garment import Garment
from garderobe.domain.handover import (
    Handover,
    HandoverPlan,
    HandoverPlans,
    HandoverState,
    PaymentMethod,
)
from garderobe.domain.identity import IdentityMode, StoredCheck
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
from garderobe.domain.photos import Bucket, PhotoPath
from garderobe.domain.pricing import Comparable
from garderobe.domain.suburbs import Suburb
from garderobe.domain.thread import Message, Note, Thread, ThreadSummary
from garderobe.repositories.rows import (
    BlockedNameRow,
    BlockRow,
    ComparableRow,
    GarmentRow,
    HandoverRow,
    IdentityCheckRow,
    IdRow,
    ListingRow,
    MessageRow,
    NearbyPageRow,
    PrivateDetailsRow,
    ProfileRow,
    PublicSellerRow,
    ShelfRow,
    ThreadRow,
    ThreadSummaryRow,
)
from garderobe.repositories.session import SupabaseSession, parse_rows

logger = logging.getLogger(__name__)

SIGNED_URL_SECONDS = 60 * 60
MAX_MESSAGES = 500

_ids = TypeAdapter(list[IdRow])
_uuid = TypeAdapter(UUID)
_count = TypeAdapter(int)
_state = TypeAdapter(HandoverState)
_garments = TypeAdapter(list[GarmentRow])
_profiles = TypeAdapter(list[ProfileRow])
_sellers = TypeAdapter(list[PublicSellerRow])
_checks = TypeAdapter(list[IdentityCheckRow])
_listings = TypeAdapter(list[ListingRow])
_private = TypeAdapter(list[PrivateDetailsRow])
_nearby = TypeAdapter(NearbyPageRow)
_shelf = TypeAdapter(ShelfRow)
_threads = TypeAdapter(list[ThreadRow])
_summaries = TypeAdapter(list[ThreadSummaryRow])
_messages = TypeAdapter(list[MessageRow])
_handovers = TypeAdapter(list[HandoverRow])
_comparables = TypeAdapter(list[ComparableRow])
_blocks = TypeAdapter(list[BlockRow])
_names = TypeAdapter(list[BlockedNameRow])


_EDIT_COLUMNS = {"ask": "ask_cents", "photos": "photo_uris"}


def _column_value(value: Any) -> Any:
    match value:
        case Money():
            return value.cents
        case tuple():
            return [photo.value for photo in value]
        case StrEnum():
            return value.value
        case _:
            return value


class SupabaseRepository:
    """Holds the session that every implementation shares within one request."""

    def __init__(self, session: SupabaseSession) -> None:
        self._session = session


class SupabaseGarmentRepository(SupabaseRepository):
    async def find_owned(self, garment_id: UUID, owner_id: UUID) -> Garment | None:
        data = await self._session.select(
            "garments",
            {
                "select": GarmentRow.COLUMNS,
                "id": f"eq.{garment_id}",
                "user_id": f"eq.{owner_id}",
                "limit": "1",
            },
        )
        rows = parse_rows(_garments, data)
        return rows[0].to_domain() if rows else None

    async def mark_listed(self, garment_id: UUID, owner_id: UUID) -> None:
        await self._session.update(
            "garments",
            {"id": f"eq.{garment_id}", "user_id": f"eq.{owner_id}"},
            {"availability": "listed for sale"},
        )


class SupabaseProfileRepository(SupabaseRepository):
    def __init__(self, session: SupabaseSession, identity_mode: IdentityMode | None = None) -> None:
        super().__init__(session)
        self._identity_mode = identity_mode

    async def own(self, user_id: UUID) -> LocalProfile:
        """Return an empty profile when the row has not been created yet."""
        data = await self._session.select(
            "profiles",
            {
                "select": "user_id,suburb,age_confirmed_at,age_declined_at",
                "user_id": f"eq.{user_id}",
                "limit": "1",
            },
        )
        rows = parse_rows(_profiles, data)
        return rows[0].to_domain() if rows else LocalProfile(user_id)

    async def settle_in(self, user_id: UUID, suburb: Suburb) -> None:
        await self._session.upsert(
            "profiles",
            {
                "user_id": str(user_id),
                "suburb": suburb.key,
                "suburb_lat": suburb.lat,
                "suburb_lng": suburb.lng,
            },
            key="user_id",
        )

    async def public_seller(self, user_id: UUID) -> PublicSeller | None:
        data = await self._session.call("get_public_seller", {"p_user_id": str(user_id)})
        rows = parse_rows(_sellers, data)
        return rows[0].to_domain(self._identity_mode) if rows else None


class SupabaseIdentityCheckRepository(SupabaseRepository):
    async def own(self, user_id: UUID) -> StoredCheck | None:
        data = await self._session.select(
            "identity_checks",
            {"select": IdentityCheckRow.COLUMNS, "user_id": f"eq.{user_id}", "limit": "1"},
        )
        rows = parse_rows(_checks, data)
        return rows[0].to_domain() if rows else None

    async def begin(self, reference: str, mode: IdentityMode, consent_version: str) -> None:
        await self._session.call(
            "begin_identity_check",
            {
                "p_reference": reference,
                "p_mode": mode.value,
                "p_consent_version": consent_version,
            },
        )

    async def remove(self) -> None:
        await self._session.call("remove_identity_check")

    async def found_under_18(self, user_id: UUID, mode: IdentityMode) -> bool:
        data = await self._session.select(
            "under_18_findings",
            {"select": "mode", "user_id": f"eq.{user_id}", "mode": f"eq.{mode}", "limit": "1"},
        )
        return bool(data)


class SupabaseListingRepository(SupabaseRepository):
    async def find(self, listing_id: UUID) -> Listing | None:
        data = await self._session.select(
            "local_listings",
            {"select": ListingRow.COLUMNS, "id": f"eq.{listing_id}", "limit": "1"},
        )
        rows = parse_rows(_listings, data)
        return rows[0].to_domain() if rows else None

    async def private_details(self, listing_id: UUID) -> PrivateDetails | None:
        data = await self._session.call(
            "get_listing_private_details", {"p_listing_ids": [str(listing_id)]}
        )
        rows = parse_rows(_private, data)
        return rows[0].to_domain() if rows else None

    async def nearby(self, centre: Suburb, search: NearbySearch) -> NearbyMatches:
        """Leave filtering, ordering and counting to Postgres, which sees every match."""
        data = await self._session.call(
            "nearby_listings",
            {
                "viewer_lat": centre.lat,
                "viewer_lng": centre.lng,
                "radius_km": search.radius_km,
                "max_price_cents": search.max_price.cents if search.max_price else None,
                "sort_key": search.sort.value,
                "category_filter": search.category,
                "size_filter": search.size,
                "suburb_filter": search.suburb,
                "page_limit": search.limit,
                "page_offset": search.offset,
            },
        )
        return parse_rows(_nearby, data).to_domain()

    async def create(self, listing: NewListing, seller_id: UUID) -> UUID:
        request, garment, suburb = listing.request, listing.garment, listing.suburb
        try:
            data = await self._session.insert(
                "local_listings",
                {
                    "piece_id": str(garment.id),
                    "seller_id": str(seller_id),
                    "status": "live",
                    "ask_cents": request.ask.cents,
                    "negotiable": request.negotiable,
                    "title": garment.display_title,
                    "brand": garment.brand,
                    "condition": request.condition.value,
                    "description": listing.description,
                    "category": garment.category,
                    "subcategory": garment.subcategory,
                    "photo_uris": [photo.value for photo in listing.photos],
                    "show_wear_count": request.show_wear_count,
                    "wear_count_at_listing": garment.wear_count,
                    "size": listing.size,
                    "suburb": suburb.name,
                    "lat": suburb.lat,
                    "lng": suburb.lng,
                    "listed_at": datetime.now(UTC).isoformat(),
                },
                returning="id",
            )
        except ConflictError as error:
            raise ConflictError("This piece is already listed.") from error
        return parse_rows(_ids, data)[0].id

    async def edit(self, listing_id: UUID, changes: ListingChanges) -> None:
        """Change the row only while it is live, in one statement that cannot race a hold."""
        columns = {
            _EDIT_COLUMNS.get(name, name): _column_value(value)
            for name, value in changes.chosen().items()
        }
        changed = await self._session.update(
            "local_listings",
            {"id": f"eq.{listing_id}", "status": "eq.live"},
            columns,
            returning="id",
        )
        if not changed:
            raise ConflictError("Something has changed. Refresh the page and try again.")

    async def own(self, statuses: Sequence[ListingStatus], limit: int, offset: int) -> Shelf:
        data = await self._session.call(
            "list_my_listings",
            {
                "p_statuses": [status.value for status in statuses] or None,
                "p_limit": limit,
                "p_offset": offset,
            },
        )
        return parse_rows(_shelf, data).to_domain(offset)

    async def withdraw(self, listing_id: UUID) -> None:
        await self._session.call("withdraw_local_listing", {"p_listing_id": str(listing_id)})

    async def record_view(self, listing_id: UUID) -> None:
        await self._session.call("increment_local_listing_views", {"listing_id": str(listing_id)})

    async def report(self, listing_id: UUID, reporter_id: UUID, reason: str) -> None:
        await self._session.insert(
            "listing_reports",
            {"listing_id": str(listing_id), "reporter_id": str(reporter_id), "reason": reason},
            returning=None,
        )


class SupabaseThreadRepository(SupabaseRepository):
    async def summaries(self) -> Sequence[ThreadSummary]:
        data = await self._session.call("list_my_threads")
        return [row.to_domain() for row in parse_rows(_summaries, data)]

    async def summary(self, thread_id: UUID) -> ThreadSummary | None:
        """Read one row, so that a long inbox does not slow down each conversation."""
        data = await self._session.call("list_my_threads", params={"id": f"eq.{thread_id}"})
        rows = parse_rows(_summaries, data)
        return rows[0].to_domain() if rows else None

    async def find(self, thread_id: UUID) -> Thread | None:
        data = await self._session.select(
            "threads", {"select": ThreadRow.COLUMNS, "id": f"eq.{thread_id}", "limit": "1"}
        )
        rows = parse_rows(_threads, data)
        return rows[0].to_domain() if rows else None

    async def find_as_buyer(self, listing_id: UUID, buyer_id: UUID) -> UUID | None:
        data = await self._session.select(
            "threads",
            {
                "select": "id",
                "listing_id": f"eq.{listing_id}",
                "buyer_id": f"eq.{buyer_id}",
                "limit": "1",
            },
        )
        rows = parse_rows(_ids, data)
        return rows[0].id if rows else None

    async def messages(self, thread_id: UUID) -> Sequence[Message]:
        """Return the latest messages in reading order, where a long history loses its start."""
        data = await self._session.select(
            "messages",
            {
                "select": MessageRow.COLUMNS,
                "thread_id": f"eq.{thread_id}",
                "order": "sent_at.desc",
                "limit": str(MAX_MESSAGES),
            },
        )
        return [row.to_domain() for row in reversed(parse_rows(_messages, data))]

    async def start(self, listing_id: UUID, note: Note, key: UUID | None) -> UUID:
        data = await self._session.call(
            "start_thread",
            {
                "p_listing_id": str(listing_id),
                "p_message": note.text,
                "p_offer_cents": note.offer.cents if note.offer else None,
                "p_idempotency_key": str(key) if key else None,
            },
        )
        return parse_rows(_uuid, data)

    async def post(self, thread_id: UUID, note: Note, key: UUID | None) -> UUID:
        arguments = {
            "p_thread_id": str(thread_id),
            "p_body": note.text,
            "p_idempotency_key": str(key) if key else None,
        }
        if note.offer:
            data = await self._session.call(
                "make_offer", {**arguments, "p_offer_cents": note.offer.cents}
            )
        else:
            data = await self._session.call("send_thread_message", arguments)
        return parse_rows(_uuid, data)

    async def mark_read(self, thread_id: UUID) -> int:
        data = await self._session.call("mark_thread_read", {"p_thread_id": str(thread_id)})
        return parse_rows(_count, data)

    async def find_offer(self, message_id: UUID) -> Offer | None:
        data = await self._session.select(
            "messages",
            {
                "select": MessageRow.COLUMNS,
                "id": f"eq.{message_id}",
                "kind": "eq.offer",
                "limit": "1",
            },
        )
        rows = parse_rows(_messages, data)
        return rows[0].to_offer() if rows else None

    async def respond_to_offer(self, message_id: UUID, response: OfferResponse) -> None:
        await self._session.call(
            "respond_to_offer", {"p_message_id": str(message_id), "p_response": response.value}
        )

    async def withdraw_offer(self, message_id: UUID) -> None:
        await self._session.call("withdraw_offer", {"p_message_id": str(message_id)})

    async def release(self, thread_id: UUID) -> None:
        await self._session.call("release_reservation", {"p_thread_id": str(thread_id)})


class SupabaseHandoverRepository(SupabaseRepository):
    async def find(self, handover_id: UUID) -> Handover | None:
        rows = await self._read({"id": f"eq.{handover_id}", "limit": "1"})
        return rows[0] if rows else None

    async def plans_for(self, thread_id: UUID) -> HandoverPlans:
        """Read the active plans apart from the newest, which could be any number later."""
        thread = {"thread_id": f"eq.{thread_id}", "order": "created_at.desc"}
        active, newest = await asyncio.gather(
            self._read({**thread, "state": "in.(proposed,agreed)"}),
            self._read({**thread, "limit": "1"}),
        )
        return HandoverPlans.of(active or newest)

    async def propose(self, thread_id: UUID, plan: HandoverPlan) -> UUID:
        return await self._plan("propose_handover", {"p_thread_id": str(thread_id)}, plan)

    async def reschedule(self, handover_id: UUID, plan: HandoverPlan) -> UUID:
        return await self._plan("reschedule_handover", {"p_handover_id": str(handover_id)}, plan)

    async def agree(self, handover_id: UUID) -> None:
        await self._respond(handover_id, "agree")

    async def decline(self, handover_id: UUID) -> None:
        await self._respond(handover_id, "decline")

    async def cancel(self, handover_id: UUID) -> None:
        await self._session.call("cancel_handover", {"p_handover_id": str(handover_id)})

    async def report_no_show(self, handover_id: UUID) -> None:
        await self._session.call("report_no_show", {"p_handover_id": str(handover_id)})

    async def confirm(
        self, handover_id: UUID, method: PaymentMethod | None, paid: Money | None
    ) -> HandoverState:
        data = await self._session.call(
            "confirm_handover",
            {
                "p_handover_id": str(handover_id),
                "p_payment_method": method.value if method else None,
                "p_paid_cents": paid.cents if paid else None,
            },
        )
        return parse_rows(_state, data)

    async def _respond(self, handover_id: UUID, response: str) -> None:
        await self._session.call(
            "respond_to_handover", {"p_handover_id": str(handover_id), "p_response": response}
        )

    async def _plan(self, function: str, target: dict[str, str], plan: HandoverPlan) -> UUID:
        data = await self._session.call(
            function,
            {
                **target,
                "p_place_name": plan.place_name,
                "p_place_suburb": plan.place_suburb,
                "p_place_note": plan.place_note,
                "p_at": plan.at.isoformat(),
            },
        )
        return parse_rows(_uuid, data)

    async def _read(self, filters: Mapping[str, str]) -> list[Handover]:
        data = await self._session.select("handovers", {"select": HandoverRow.COLUMNS, **filters})
        return [row.to_domain() for row in parse_rows(_handovers, data)]


class SupabaseComparableRepository(SupabaseRepository):
    async def similar_to(self, garment: Garment) -> Sequence[Comparable]:
        data = await self._session.call(
            "price_comparables",
            {
                "p_category": garment.category,
                "p_subcategory": garment.subcategory,
                "p_brand": garment.brand,
            },
        )
        return [row.to_domain() for row in parse_rows(_comparables, data)]


class SupabaseBlockRepository(SupabaseRepository):
    async def blocked_by(self, user_id: UUID) -> Sequence[BlockedPerson]:
        data = await self._session.select(
            "user_blocks",
            {
                "select": "blocked_id,created_at",
                "blocker_id": f"eq.{user_id}",
                "order": "created_at.desc",
            },
        )
        rows = parse_rows(_blocks, data)
        if not rows:
            return []
        found = await self._session.call(
            "get_blocked_user_names", {"p_user_ids": [str(row.blocked_id) for row in rows]}
        )
        names = {row.user_id: row.local_name for row in parse_rows(_names, found)}
        return [row.to_domain(names) for row in rows]

    async def block(self, user_id: UUID) -> None:
        await self._change("block_user", user_id)

    async def unblock(self, user_id: UUID) -> None:
        await self._change("unblock_user", user_id)

    async def _change(self, function: str, user_id: UUID) -> None:
        try:
            await self._session.call(function, {"p_user_id": str(user_id)})
        except NotFoundError as error:
            raise NotFoundError("That person could not be found.") from error


class SupabasePhotoSigner(SupabaseRepository):
    async def sign(self, photos: Iterable[PhotoPath]) -> Mapping[PhotoPath, str]:
        """Make one request for each bucket, at the same time."""
        by_bucket: dict[Bucket, list[PhotoPath]] = {}
        for photo in dict.fromkeys(photos):
            by_bucket.setdefault(photo.bucket, []).append(photo)
        batches = await asyncio.gather(
            *(self._sign_bucket(bucket, paths) for bucket, paths in by_bucket.items())
        )
        return {photo: url for batch in batches for photo, url in batch.items()}

    async def _sign_bucket(self, bucket: Bucket, photos: list[PhotoPath]) -> dict[PhotoPath, str]:
        """Return no addresses when signing fails, so that the page still shows its text."""
        try:
            signed = await self._session.sign(
                bucket.value, [photo.value for photo in photos], SIGNED_URL_SECONDS
            )
        except DomainError:
            logger.warning("Photos in %s could not be signed.", bucket.value)
            return {}
        return {photo: signed[photo.value] for photo in photos if photo.value in signed}

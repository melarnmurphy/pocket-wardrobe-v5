"""The Supabase repositories, with every HTTP call answered by a mock transport."""

import json
from collections.abc import Callable
from datetime import UTC, date, datetime
from typing import Any
from uuid import UUID, uuid4

import httpx
import pytest

from garderobe.domain.age import AgeAnswer
from garderobe.domain.errors import (
    ConflictError,
    DomainError,
    ForbiddenError,
    InvalidError,
    NotFoundError,
    UnauthenticatedError,
    UnavailableError,
)
from garderobe.domain.handover import HandoverPlan, HandoverPlans, HandoverState, PaymentMethod
from garderobe.domain.identity import FailureReason, IdentityMode
from garderobe.domain.listing import (
    Condition,
    ListingChanges,
    ListingRequest,
    ListingStatus,
    NewListing,
    PrivateDetails,
)
from garderobe.domain.money import Money
from garderobe.domain.nearby import NearbySearch, NearbySort
from garderobe.domain.people import IdentityBadge
from garderobe.domain.photos import PhotoPath
from garderobe.domain.suburbs import SuburbDirectory
from garderobe.domain.thread import Note
from garderobe.repositories.session import SupabaseSession
from garderobe.repositories.supabase import (
    SupabaseBlockRepository,
    SupabaseComparableRepository,
    SupabaseGarmentRepository,
    SupabaseHandoverRepository,
    SupabaseIdentityCheckRepository,
    SupabaseListingRepository,
    SupabasePhotoSigner,
    SupabaseProfileRepository,
    SupabaseThreadRepository,
)
from tests.builders import BUYER, GARMENT, HANDOVER, LISTING, OFFER, SELLER, THREAD, a_garment

BASE = "https://project.supabase.test"
Handler = Callable[[httpx.Request], httpx.Response]

LISTING_ROW: dict[str, Any] = {
    "id": str(LISTING),
    "piece_id": str(GARMENT),
    "seller_id": str(SELLER),
    "status": "live",
    "ask_cents": 6000,
    "currency": "AUD",
    "negotiable": True,
    "title": None,
    "brand": None,
    "condition": None,
    "description": "",
    "category": "outerwear",
    "subcategory": "blazer",
    "size": None,
    "suburb": "norwood",
    "photo_uris": [f"{SELLER}/a.jpg"],
    "show_wear_count": True,
    "listed_at": "2026-12-20T00:00:00+00:00",
    "created_at": "2026-12-20T00:00:00+00:00",
}


class Supabase:
    """Records each request and answers with the next prepared response."""

    def __init__(self, *responses: httpx.Response | Handler) -> None:
        self._responses = list(responses)
        self.requests: list[httpx.Request] = []
        http = httpx.AsyncClient(transport=httpx.MockTransport(self._answer))
        self.session = SupabaseSession(
            http, base_url=BASE, anon_key="anon", access_token="user-token"
        )

    def _answer(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        response = self._responses.pop(0)
        return response if isinstance(response, httpx.Response) else response(request)

    @property
    def sent(self) -> Any:
        return json.loads(self.requests[-1].content)


def ok(data: Any) -> httpx.Response:
    return httpx.Response(200, json=data)


def refused(status: int, code: str, message: str) -> httpx.Response:
    return httpx.Response(status, json={"code": code, "message": message})


async def test_every_call_carries_the_persons_own_token() -> None:
    supabase = Supabase(ok([]))
    assert await SupabaseGarmentRepository(supabase.session).find_owned(GARMENT, SELLER) is None
    request = supabase.requests[0]
    assert request.headers["authorization"] == "Bearer user-token"
    assert request.headers["apikey"] == "anon"
    assert request.url.params["user_id"] == f"eq.{SELLER}"


@pytest.mark.parametrize(
    ("price", "currency", "paid"),
    [
        (49.95, "AUD", Money(4_995)),
        (49.95, None, Money(4_995)),
        (49.95, "USD", None),
        (None, "AUD", None),
    ],
)
async def test_garment_price_is_read_exactly_and_only_in_australian_dollars(
    price: float | None, currency: str | None, paid: Money | None
) -> None:
    row = {
        "id": str(GARMENT),
        "user_id": str(SELLER),
        "title": "Blazer",
        "brand": None,
        "category": "outerwear",
        "subcategory": None,
        "size": None,
        "wear_count": 2,
        "purchase_price": price,
        "purchase_currency": currency,
        "archived_at": None,
        "deleted_at": None,
        "garment_images": [{"image_type": "cutout", "storage_path": f"{SELLER}/a.png"}],
    }
    garments = SupabaseGarmentRepository(Supabase(ok([row])).session)
    garment = await garments.find_owned(GARMENT, SELLER)
    assert garment is not None
    assert garment.paid == paid
    assert garment.images[0].is_cutout


async def test_a_listing_is_read_without_its_stored_point() -> None:
    supabase = Supabase(ok([LISTING_ROW]))
    listing = await SupabaseListingRepository(supabase.session).find(LISTING)
    assert listing is not None
    assert listing.title == "blazer"
    columns = supabase.requests[0].url.params["select"].split(",")
    private = {"agreed_price_cents", "sold_for_cents", "wear_count_at_listing"}
    assert not ({"lat", "lng", "*"} | private) & set(columns)


async def test_a_listing_outlives_its_piece() -> None:
    supabase = Supabase(ok([{**LISTING_ROW, "piece_id": None}]))
    listing = await SupabaseListingRepository(supabase.session).find(LISTING)
    assert listing is not None
    assert listing.piece_id is None


async def test_private_details_come_from_their_function() -> None:
    row = {
        "listing_id": str(LISTING),
        "agreed_price_cents": 5000,
        "sold_for_cents": None,
        "wear_count_at_listing": 0,
    }
    supabase = Supabase(ok([row]), ok([]))
    listings = SupabaseListingRepository(supabase.session)
    assert await listings.private_details(LISTING) == PrivateDetails(Money(5000), None, 0)
    assert supabase.requests[0].url.path.endswith("/rpc/get_listing_private_details")
    assert supabase.sent == {"p_listing_ids": [str(LISTING)]}
    assert await listings.private_details(LISTING) is None


async def test_a_removal_is_read_when_the_database_reports_one() -> None:
    row = {
        **LISTING_ROW,
        "status": "withdrawn",
        "wear_count_at_listing": 7,
        "agreed_price_cents": None,
        "sold_for_cents": None,
        "removed_after_report": True,
    }
    supabase = Supabase(ok({"listings": [row], "total": 1}))
    shelf = await SupabaseListingRepository(supabase.session).own([], 1, 0)
    assert shelf.listings[0].details.removed_after_report


async def test_listing_a_removed_piece_again_is_explained() -> None:
    body = {"code": "P0001", "message": "forbidden", "details": "removed_after_report"}
    supabase = Supabase(httpx.Response(400, json=body))
    with pytest.raises(ForbiddenError, match="taken down after a report"):
        await SupabaseListingRepository(supabase.session).create(new_listing(), SELLER)


@pytest.mark.parametrize(
    ("listing", "holds"),
    [
        ({"reserved_for_thread_id": str(THREAD)}, True),
        ({"reserved_for_thread_id": str(OFFER)}, False),
        ({"reserved_for_thread_id": None}, False),
        (None, False),
    ],
)
async def test_a_thread_knows_whether_it_holds_the_piece(
    listing: dict[str, str | None] | None, holds: bool
) -> None:
    row = {
        "id": str(THREAD),
        "listing_id": str(LISTING),
        "buyer_id": str(BUYER),
        "seller_id": str(SELLER),
        "state": "open",
        "last_message_at": "2026-12-20T00:00:00+00:00",
        "created_at": "2026-12-20T00:00:00+00:00",
        "listing": listing,
    }
    thread = await SupabaseThreadRepository(Supabase(ok([row])).session).find(THREAD)
    assert thread is not None
    assert thread.holds_piece is holds


async def test_release_and_one_summary_name_the_thread() -> None:
    supabase = Supabase(httpx.Response(204), ok([]))
    threads = SupabaseThreadRepository(supabase.session)
    await threads.release(THREAD)
    assert supabase.requests[0].url.path.endswith("/rpc/release_reservation")
    assert supabase.sent == {"p_thread_id": str(THREAD)}
    assert await threads.summary(THREAD) is None
    assert supabase.requests[1].url.params["id"] == f"eq.{THREAD}"


async def test_nearby_sends_the_suburb_centre() -> None:
    page = {
        "listings": [{**LISTING_ROW, "distance_km": 2.5, "display_lat": -34.9}],
        "total": 7,
        "suburbs": [{"suburb": "norwood", "count": 9}],
    }
    supabase = Supabase(ok(page))
    unley = SuburbDirectory.adelaide().search("unley")[0]
    search = NearbySearch(
        radius_km=10,
        sort=NearbySort.PRICE,
        max_price=Money(9_000),
        category="shoes",
        size="8",
        suburb="Norwood",
        limit=20,
        offset=40,
    )
    found = await SupabaseListingRepository(supabase.session).nearby(unley, search)
    assert found.listings[0].distance_km == 2.5
    assert (found.total, found.by_suburb) == (7, {"norwood": 9})
    assert supabase.requests[0].url.path == "/rest/v1/rpc/nearby_listings"
    assert supabase.sent == {
        "viewer_lat": unley.lat,
        "viewer_lng": unley.lng,
        "radius_km": 10,
        "max_price_cents": 9_000,
        "sort_key": "price",
        "category_filter": "shoes",
        "size_filter": "8",
        "suburb_filter": "Norwood",
        "page_limit": 20,
        "page_offset": 40,
    }


def new_listing() -> NewListing:
    request = ListingRequest(garment_id=GARMENT, ask=Money(6_000), condition=Condition.GOOD)
    norwood = SuburbDirectory.adelaide().search("norwood")[0]
    return NewListing.compose(request, a_garment(), norwood, SELLER)


async def test_creating_a_listing_asks_only_for_its_id() -> None:
    supabase = Supabase(ok([{"id": str(LISTING)}]))
    created = await SupabaseListingRepository(supabase.session).create(new_listing(), SELLER)
    assert created == LISTING
    assert supabase.requests[0].url.params["select"] == "id"
    assert (supabase.sent["lat"], supabase.sent["title"]) == (-34.9203, "Linen blazer")
    assert supabase.sent["condition"] == "good"


@pytest.mark.parametrize(
    "response", [refused(409, "23505", "duplicate key"), refused(400, "P0001", "conflict")]
)
async def test_a_second_listing_for_one_piece_is_explained(response: httpx.Response) -> None:
    with pytest.raises(ConflictError, match="already listed"):
        await SupabaseListingRepository(Supabase(response).session).create(new_listing(), SELLER)


@pytest.mark.parametrize(
    ("response", "error"),
    [
        (refused(400, "P0001", "not_found"), NotFoundError),
        (refused(400, "P0001", "forbidden"), ForbiddenError),
        (refused(400, "P0001", "conflict"), ConflictError),
        (refused(400, "P0001", "invalid"), InvalidError),
        (refused(403, "42501", "new row violates row-level security policy"), ForbiddenError),
        (refused(400, "23514", "violates check constraint"), InvalidError),
        (refused(401, "PGRST301", "JWT expired"), UnauthenticatedError),
        (refused(400, "P0001", "secret table detail"), UnavailableError),
        (httpx.Response(502, text="bad gateway"), UnavailableError),
    ],
)
async def test_database_refusals_become_safe_messages(
    response: httpx.Response, error: type[DomainError]
) -> None:
    with pytest.raises(error) as caught:
        await SupabaseListingRepository(Supabase(response).session).withdraw(LISTING)
    for leaked in ("row-level", "constraint", "secret", "JWT"):
        assert leaked not in caught.value.message


async def test_a_timeout_and_a_strange_shape_are_unavailable() -> None:
    def time_out(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("slow", request=request)

    with pytest.raises(UnavailableError):
        await SupabaseListingRepository(Supabase(time_out).session).find(LISTING)
    with pytest.raises(UnavailableError):
        await SupabaseListingRepository(Supabase(ok([{"id": 1}])).session).find(LISTING)


async def test_photos_are_signed_in_one_batch_for_each_bucket() -> None:
    def sign(request: httpx.Request) -> httpx.Response:
        bucket = request.url.path.rsplit("/", 1)[-1]
        return ok(
            [
                {"path": path, "signedURL": f"/object/sign/{bucket}/{path}?token=t", "error": None}
                for path in json.loads(request.content)["paths"]
            ]
        )

    supabase = Supabase(sign, sign)
    original = PhotoPath("u/a.jpg")
    crop, cutout = PhotoPath("u/draft-crops/s/b.jpg"), PhotoPath("u/pipeline-cutouts/c.png")
    signed = await SupabasePhotoSigner(supabase.session).sign([original, crop, cutout, original])
    prefix = f"{BASE}/storage/v1/object/sign"
    assert signed == {
        original: f"{prefix}/garment-originals/u/a.jpg?token=t",
        crop: f"{prefix}/garment-cutouts/u/draft-crops/s/b.jpg?token=t",
        cutout: f"{prefix}/garment-cutouts/u/pipeline-cutouts/c.png?token=t",
    }
    assert len(supabase.requests) == 2


async def test_a_photo_that_cannot_be_signed_is_left_out() -> None:
    partial = ok(
        [
            {"path": "u/a.jpg", "signedURL": None, "error": "not found"},
            {"path": "u/b.jpg", "signedURL": "/object/sign/x", "error": None},
        ]
    )
    photos = [PhotoPath("u/a.jpg"), PhotoPath("u/b.jpg")]
    assert list(await SupabasePhotoSigner(Supabase(partial).session).sign(photos)) == [photos[1]]
    assert await SupabasePhotoSigner(Supabase(httpx.Response(500)).session).sign(photos) == {}
    assert await SupabasePhotoSigner(Supabase().session).sign([]) == {}


async def test_thread_functions_send_the_contract_arguments() -> None:
    new_id = uuid4()
    supabase = Supabase(
        ok(str(new_id)), ok(str(new_id)), ok(str(new_id)), ok(3), httpx.Response(204)
    )
    threads = SupabaseThreadRepository(supabase.session)
    key = uuid4()
    assert await threads.start(LISTING, Note("Hi", Money(0)), key) == new_id
    assert supabase.sent == {
        "p_listing_id": str(LISTING),
        "p_message": "Hi",
        "p_offer_cents": 0,
        "p_idempotency_key": str(key),
    }
    assert await threads.post(THREAD, Note("", Money(4_000)), key) == new_id
    assert supabase.sent == {
        "p_thread_id": str(THREAD),
        "p_offer_cents": 4000,
        "p_body": "",
        "p_idempotency_key": str(key),
    }
    assert await threads.post(THREAD, Note("Hi"), None) == new_id
    assert supabase.sent == {
        "p_thread_id": str(THREAD),
        "p_body": "Hi",
        "p_idempotency_key": None,
    }
    assert await threads.mark_read(THREAD) == 3
    await threads.withdraw_offer(OFFER)
    assert [request.url.path.rsplit("/", 1)[-1] for request in supabase.requests] == [
        "start_thread",
        "make_offer",
        "send_thread_message",
        "mark_thread_read",
        "withdraw_offer",
    ]


async def test_messages_are_returned_in_reading_order() -> None:
    def row(kind: str, minute: int) -> dict[str, Any]:
        return {
            "id": str(uuid4()),
            "thread_id": str(THREAD),
            "sender_id": str(BUYER),
            "kind": kind,
            "body": kind,
            "offer_cents": 4000 if kind == "offer" else None,
            "offer_status": "pending",
            "sent_at": f"2026-12-20T00:0{minute}:00+00:00",
            "read_at": None,
        }

    supabase = Supabase(ok([row("offer", 2), row("text", 1)]))
    messages = await SupabaseThreadRepository(supabase.session).messages(THREAD)
    assert [message.body for message in messages] == ["text", "offer"]
    assert messages[0].offer_state is None
    assert messages[1].offer_amount == Money(4_000)


HANDOVER_ROW: dict[str, Any] = {
    "id": str(HANDOVER),
    "thread_id": str(THREAD),
    "place_name": "Town Hall",
    "place_suburb": "Norwood",
    "place_note": None,
    "at": "2026-12-24T00:00:00+00:00",
    "proposed_by": str(BUYER),
    "state": "agreed",
    "payment_method": "cash",
    "paid_cents": 5500,
    "completed_at": None,
    "seller_confirmed": False,
    "buyer_confirmed": True,
    "no_show_by": None,
    "threads": {"buyer_id": str(BUYER), "seller_id": str(SELLER)},
}


async def test_an_agreed_plan_is_read_beside_a_suggested_change() -> None:
    change = {**HANDOVER_ROW, "id": str(uuid4()), "state": "proposed"}

    def answer(request: httpx.Request) -> httpx.Response:
        return ok([change, HANDOVER_ROW] if "state" in request.url.params else [change])

    supabase = Supabase(answer, answer)
    plans = await SupabaseHandoverRepository(supabase.session).plans_for(THREAD)
    assert plans.current
    assert plans.suggestion
    assert (plans.current.id, str(plans.suggestion.id)) == (HANDOVER, change["id"])
    states = {request.url.params.get("state") for request in supabase.requests}
    assert states == {"in.(proposed,agreed)", None}

    nothing = SupabaseHandoverRepository(Supabase(ok([]), ok([])).session)
    assert await nothing.plans_for(THREAD) == HandoverPlans()


async def test_rescheduling_names_the_plan_that_the_person_saw() -> None:
    supabase = Supabase(ok(str(HANDOVER)))
    at = datetime(2030, 1, 1, tzinfo=UTC)
    plan = HandoverPlan("Hall", "Norwood", None, at)
    await SupabaseHandoverRepository(supabase.session).reschedule(HANDOVER, plan)
    assert supabase.requests[0].url.path.endswith("/rpc/reschedule_handover")
    assert supabase.sent == {
        "p_handover_id": str(HANDOVER),
        "p_place_name": "Hall",
        "p_place_suburb": "Norwood",
        "p_place_note": None,
        "p_at": at.isoformat(),
    }


async def test_an_edit_names_only_what_changed_and_only_while_live() -> None:
    supabase = Supabase(ok([{"id": str(LISTING)}]), ok([]))
    listings = SupabaseListingRepository(supabase.session)
    changes = ListingChanges(
        ask=Money(7_000),
        size=None,
        condition=Condition.WORN,
        photos=(PhotoPath(f"{SELLER}/a.jpg"),),
    )
    await listings.edit(LISTING, changes)
    request = supabase.requests[0]
    assert request.method == "PATCH"
    assert request.url.params["id"] == f"eq.{LISTING}"
    assert request.url.params["status"] == "eq.live"
    assert supabase.sent == {
        "ask_cents": 7000,
        "size": None,
        "condition": "worn",
        "photo_uris": [f"{SELLER}/a.jpg"],
    }
    with pytest.raises(ConflictError):
        await listings.edit(LISTING, changes)


async def test_a_seller_reads_a_page_of_their_own_listings() -> None:
    row = {
        **LISTING_ROW,
        "status": "sold",
        "wear_count_at_listing": 7,
        "agreed_price_cents": 5000,
        "sold_for_cents": 4800,
    }
    supabase = Supabase(ok({"listings": [row], "total": 4}), ok({"listings": [], "total": 0}))
    listings = SupabaseListingRepository(supabase.session)
    shelf = await listings.own([ListingStatus.SOLD], 1, 2)
    assert supabase.sent == {"p_statuses": ["sold"], "p_limit": 1, "p_offset": 2}
    assert (shelf.total, shelf.next_offset) == (4, 3)
    assert shelf.listings[0].details == PrivateDetails(Money(5_000), Money(4_800), 7)
    await listings.own([], 1, 0)
    assert supabase.sent["p_statuses"] is None


async def test_a_suburb_is_saved_with_its_centre() -> None:
    supabase = Supabase(httpx.Response(201))
    suburb = SuburbDirectory.adelaide().require("Norwood")
    await SupabaseProfileRepository(supabase.session).settle_in(SELLER, suburb)
    request = supabase.requests[0]
    assert (request.method, request.url.params["on_conflict"]) == ("POST", "user_id")
    assert "resolution=merge-duplicates" in request.headers["prefer"]
    assert supabase.sent == {
        "user_id": str(SELLER),
        "suburb": "norwood",
        "suburb_lat": -34.9203,
        "suburb_lng": 138.6295,
    }


async def test_handover_reads_both_people_and_confirms() -> None:
    supabase = Supabase(ok([HANDOVER_ROW]), ok("completed"))
    handovers = SupabaseHandoverRepository(supabase.session)
    handover = await handovers.find(HANDOVER)
    assert handover is not None
    assert (handover.seller_id, handover.paid) == (SELLER, Money(5_500))
    state = await handovers.confirm(HANDOVER, PaymentMethod.CASH, None)
    assert state is HandoverState.COMPLETED
    assert supabase.sent["p_paid_cents"] is None


@pytest.mark.parametrize(
    ("confirmed", "declined", "answer"),
    [
        (None, None, AgeAnswer.UNANSWERED),
        ("2026-12-01T00:00:00+00:00", None, AgeAnswer.CONFIRMED),
        (None, "2026-12-01T00:00:00+00:00", AgeAnswer.DECLINED),
        ("2026-12-01T00:00:00+00:00", "2026-12-02T00:00:00+00:00", AgeAnswer.DECLINED),
    ],
)
async def test_a_profile_reads_both_age_columns(
    confirmed: str | None, declined: str | None, answer: AgeAnswer
) -> None:
    row = {
        "user_id": str(SELLER),
        "suburb": None,
        "age_confirmed_at": confirmed,
        "age_declined_at": declined,
    }
    supabase = Supabase(ok([row]))
    assert (await SupabaseProfileRepository(supabase.session).own(SELLER)).age is answer
    assert "age_confirmed_at" in supabase.requests[0].url.params["select"]


@pytest.mark.parametrize(
    ("running", "stored", "shown"),
    [
        (IdentityMode.TEST, "test", date(2026, 12, 1)),
        (IdentityMode.LIVE, "live", date(2026, 12, 1)),
        (IdentityMode.LIVE, "test", None),
        (IdentityMode.TEST, "live", None),
        (None, "test", None),
        (IdentityMode.TEST, None, None),
    ],
)
async def test_a_badge_shows_only_in_the_mode_that_earned_it(
    running: IdentityMode | None, stored: str | None, shown: date | None
) -> None:
    row = {
        "user_id": str(SELLER),
        "local_name": "Alex",
        "suburb": None,
        "completed_handovers": 2,
        "no_shows": 0,
        "member_since": "2026-01-05",
        "id_check_mode": stored,
        "id_checked_on": "2026-12-01" if stored else None,
    }
    profiles = SupabaseProfileRepository(Supabase(ok([row])).session, identity_mode=running)
    seller = await profiles.public_seller(SELLER)
    assert seller is not None
    assert seller.id_check == (IdentityBadge(running, shown) if running and shown else None)


async def test_an_identity_check_is_read_and_begun_as_the_person() -> None:
    row = {
        "provider_reference": "vs_1",
        "mode": "test",
        "status": "failed",
        "failure_reason": "declined",
        "consent_version": "v1",
        "decided_at": "2026-12-20T00:00:00+00:00",
    }
    supabase = Supabase(ok([row]), ok([]), httpx.Response(204))
    checks = SupabaseIdentityCheckRepository(supabase.session)
    check = await checks.own(BUYER)
    assert check is not None
    assert check.failure is FailureReason.DECLINED
    assert await checks.own(BUYER) is None
    await checks.begin("vs_2", IdentityMode.TEST, "v1")
    assert supabase.requests[0].url.params["user_id"] == f"eq.{BUYER}"
    assert supabase.requests[2].url.path.endswith("/rpc/begin_identity_check")
    assert json.loads(supabase.requests[2].content) == {
        "p_reference": "vs_2",
        "p_mode": "test",
        "p_consent_version": "v1",
    }


async def test_a_check_is_removed_and_a_finding_is_read_in_one_mode() -> None:
    supabase = Supabase(httpx.Response(204), ok([{"mode": "test"}]), ok([]))
    checks = SupabaseIdentityCheckRepository(supabase.session)
    await checks.remove()
    assert supabase.requests[0].url.path.endswith("/rpc/remove_identity_check")
    assert await checks.found_under_18(BUYER, IdentityMode.TEST)
    assert not await checks.found_under_18(BUYER, IdentityMode.LIVE)
    assert supabase.requests[1].url.params["user_id"] == f"eq.{BUYER}"
    assert [request.url.params["mode"] for request in supabase.requests[1:]] == [
        "eq.test",
        "eq.live",
    ]


async def test_people_comparables_and_blocks() -> None:
    seller_row = {
        "user_id": str(SELLER),
        "local_name": "Alex",
        "suburb": None,
        "completed_handovers": 2,
        "no_shows": 0,
        "member_since": "2026-01-05",
    }
    profiles = SupabaseProfileRepository(Supabase(ok([]), ok([seller_row]), ok([])).session)
    assert (await profiles.own(BUYER)).suburb is None
    seller = await profiles.public_seller(SELLER)
    assert seller is not None
    assert seller.member_since is not None
    assert await profiles.public_seller(SELLER) is None

    comparable = {
        "kind": "sold",
        "price_cents": 5000,
        "brand": None,
        "condition": "worn",
        "listed_on": "2026-11-01",
    }
    supabase = Supabase(ok([comparable]))
    assert len(await SupabaseComparableRepository(supabase.session).similar_to(a_garment())) == 1
    assert supabase.sent["p_brand"] == "Country Road"

    other: UUID = uuid4()
    supabase = Supabase(
        ok([{"blocked_id": str(other), "created_at": "2026-12-01T00:00:00+00:00"}]), ok([])
    )
    blocked = await SupabaseBlockRepository(supabase.session).blocked_by(BUYER)
    assert [(person.user_id, person.local_name) for person in blocked] == [(other, None)]

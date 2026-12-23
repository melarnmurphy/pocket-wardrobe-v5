"""The marketplace from end to end, against the real migrations, Auth and Storage.

Run it with `uv run pytest -m integration`. The README explains how to start the stack.
"""

from __future__ import annotations

from typing import Any
from uuid import UUID, uuid4

import httpx
import pytest

from tests.integration.conftest import Api, Market, People
from tests.integration.stack import CUTOUTS, ORIGINALS, LocalStack, Person

pytestmark = pytest.mark.integration

ORIGINAL_BYTES = b"\xff\xd8\xff original photo"
CUTOUT_BYTES = b"\xff\xd8\xff cutout photo"


def upload_both(stack: LocalStack, owner: Person) -> list[str]:
    name = f"{uuid4()}.jpg"
    return [
        stack.upload(owner, ORIGINALS, name, ORIGINAL_BYTES),
        stack.upload(owner, CUTOUTS, f"draft-crops/{uuid4()}/{name}", CUTOUT_BYTES),
    ]


def keys_in(value: Any) -> set[str]:
    if isinstance(value, dict):
        return set(value) | {key for item in value.values() for key in keys_in(item)}
    if isinstance(value, list):
        return {key for item in value for key in keys_in(item)}
    return set()


def numbers_in(value: Any) -> set[float]:
    """Collect numbers only, because an ID or a time could contain the same digits by chance."""
    if isinstance(value, dict):
        return numbers_in(list(value.values()))
    if isinstance(value, list):
        return {number for item in value for number in numbers_in(item)}
    is_number = isinstance(value, int | float) and not isinstance(value, bool)
    return {float(value)} if is_number else set()


def bodies_in(value: Any) -> str:
    """Collect the text of messages, where a system message could repeat a price."""
    if isinstance(value, list):
        return " ".join(bodies_in(item) for item in value)
    if not isinstance(value, dict):
        return ""
    texts = [str(item) for key, item in value.items() if key.endswith("body")]
    return " ".join([*texts, *(bodies_in(item) for item in value.values())])


def nearby_ids(api: Api, person: Person, **query: Any) -> list[str]:
    return [item["id"] for item in api.get(person, "/listings/nearby", **query)["listings"]]


# Listings and photos


def test_a_buyer_loads_photos_from_both_buckets(market: Market) -> None:
    seller, buyer = market.people.seller, market.people.buyer
    paths = upload_both(market.stack, seller)
    assert market.stack.storage_status(buyer, ORIGINALS, paths[0]) != 200

    listing_id = market.list_piece(seller, photo_uris=paths)
    page = market.api.get(buyer, f"/listings/{listing_id}")
    urls = page["listing"]["photo_urls"]
    assert [httpx.get(url).content for url in urls] == [ORIGINAL_BYTES, CUTOUT_BYTES]
    assert page["seller"]["local_name"] == "seller"
    assert page["listing"]["wear_count"] == 7
    assert (page["is_mine"], page["my_thread_id"]) == (False, None)


def test_a_piece_brings_its_own_photos(market: Market) -> None:
    seller = market.people.seller
    garment_id = market.stack.garment(seller)
    for path, kind in zip(upload_both(market.stack, seller), ("original", "cutout"), strict=True):
        row = {"garment_id": str(garment_id), "image_type": kind, "storage_path": path}
        market.stack.insert(seller, "garment_images", row)
    body = {"garment_id": str(garment_id), "ask_cents": 4_000, "condition": "like new"}
    listing_id = market.api.create(seller, "/listings", body)

    page = market.api.get(market.people.buyer, f"/listings/{listing_id}")
    loaded = {httpx.get(url).content for url in page["listing"]["photo_urls"]}
    assert loaded <= {ORIGINAL_BYTES, CUTOUT_BYTES}
    assert loaded
    again = market.api.refused(seller, "POST", "/listings", 409, body)
    assert "already listed" in again["message"]
    garment = market.stack.admin_select("garments", "availability", id=f"eq.{garment_id}")
    assert garment == [{"availability": "listed for sale"}]


def test_nobody_lists_another_persons_piece_or_photo(market: Market) -> None:
    seller, rival = market.people.seller, market.people.rival
    body = {
        "garment_id": str(market.stack.garment(seller)),
        "ask_cents": 4_000,
        "condition": "good",
    }
    market.api.refused(rival, "POST", "/listings", 404, body)
    stolen = {**body, "garment_id": str(market.stack.garment(rival))}
    stolen["photo_uris"] = [f"{seller.id}/a.jpg"]
    assert (
        "photos that you uploaded"
        in market.api.refused(rival, "POST", "/listings", 422, stolen)["message"]
    )


def test_a_listing_outlives_its_piece(market: Market) -> None:
    seller, buyer = market.people.seller, market.people.buyer
    garment_id = market.stack.garment(seller)
    body = {"garment_id": str(garment_id), "ask_cents": 4_000, "condition": "good"}
    listing_id = market.api.create(seller, "/listings", body)
    thread_id = market.start(buyer, listing_id)
    market.stack.delete(seller, "garments", garment_id)

    page = market.api.get(seller, f"/listings/{listing_id}")
    assert (page["listing"]["piece_id"], page["listing"]["status"]) == (None, "withdrawn")
    assert market.api.get(buyer, f"/threads/{thread_id}")["thread"]["is_closed"]


# Nearby


def test_nearby_follows_the_radius_and_filters(market: Market) -> None:
    people, api = market.people, market.api
    size = f"size {uuid4().hex[:8]}"
    close = market.list_piece(people.seller, ask=9_000, size=size)
    far = market.list_piece(people.other_seller, ask=2_000, size=size)

    assert nearby_ids(api, people.buyer, radius_km=5, size=size) == [close]
    assert nearby_ids(api, people.buyer, radius_km=15, size=size) == [close, far]
    assert nearby_ids(api, people.buyer, radius_km=15, size=size.upper(), sort="price") == [
        far,
        close,
    ]
    assert nearby_ids(api, people.buyer, radius_km=15, size=size, max_price_cents=3_000) == [far]
    assert nearby_ids(api, people.buyer, size=size, category="OuterWear") == [close, far]
    assert nearby_ids(api, people.buyer, size=size, category="shoes") == []

    page = api.get(people.buyer, "/listings/nearby", radius_km=15, size=size)
    assert page["centre"]["suburb"] == "Unley"
    assert {pin["name"]: pin["count"] for pin in page["suburbs"]} == {"Norwood": 1, "Glenelg": 1}
    assert 3 < page["listings"][0]["distance_km"] < 5


@pytest.mark.parametrize("size", ["10*", "%", "a,b", '6 "tall"', "(8)", "é_\\"])
def test_a_size_is_matched_as_plain_text(market: Market, size: str) -> None:
    listing_id = market.list_piece(market.people.seller, size=size)
    market.list_piece(market.people.seller, size="10 long")
    found = market.api.get(market.people.buyer, "/listings/nearby", size=size)["listings"]
    assert listing_id in [item["id"] for item in found]
    assert {item["size"] for item in found} == {size}


@pytest.mark.parametrize("sort", ["closest", "newest", "price"])
def test_pages_cover_more_than_a_thousand_matches_once_each(market: Market, sort: str) -> None:
    """PostgREST returns at most 1,000 rows, so counting rows in the API would be wrong."""
    people, stack, api = market.people, market.stack, market.api
    size = f"size {uuid4().hex[:8]}"
    pieces = [str(uuid4()) for _ in range(1_050)]
    owned = {"user_id": str(people.seller.id), "category": "outerwear"}
    listed_at = "2026-01-01T00:00:00+00:00"
    stack.admin_insert("garments", [{"id": piece, **owned} for piece in pieces])
    rows = [
        stack.listing_row(
            people.seller,
            UUID(piece),
            suburb="Unley" if index < 1_000 else "Norwood",
            size=size,
            listed_at=listed_at,
        )
        for index, piece in enumerate(pieces)
    ]
    stack.admin_insert("local_listings", rows)
    try:
        seen: list[str] = []
        offset: int | None = 0
        while offset is not None:
            query = {"size": size, "sort": sort, "limit": 200, "offset": offset}
            page = api.get(people.buyer, "/listings/nearby", **query)
            assert page["total"] == 1_050
            assert {it["name"]: it["count"] for it in page["suburbs"]} == {
                "Unley": 1_000,
                "Norwood": 50,
            }
            seen += [item["id"] for item in page["listings"]]
            offset = page["next_offset"]
        assert len(seen) == len(set(seen)) == 1_050
        assert set(seen) == {row["id"] for row in rows}

        query = {"size": size, "sort": sort, "suburb": "Norwood SA", "limit": 30}
        chosen = api.get(people.buyer, "/listings/nearby", **query)
        assert (chosen["total"], chosen["next_offset"]) == (50, 30)
        assert {item["suburb"] for item in chosen["listings"]} == {"Norwood"}
        assert sum(pin["count"] for pin in chosen["suburbs"]) == 1_050
    finally:
        stack.admin_delete("local_listings", "piece_id", pieces)
        stack.admin_delete("garments", "id", pieces)


# Price guide


def test_the_price_guide_moves_from_silence_to_asking_to_sold(market: Market) -> None:
    people, stack = market.people, market.stack
    kind = f"coat {uuid4().hex[:8]}"
    garment_id = stack.garment(people.buyer, subcategory=kind, purchase_price=200, wear_count=4)

    def comparable(**changes: Any) -> dict[str, Any]:
        piece = stack.garment(people.other_seller, subcategory=kind)
        return stack.listing_row(people.other_seller, piece, subcategory=kind, **changes)

    def guide() -> Any:
        query = {"garment_id": str(garment_id), "ask_cents": 9_000}
        return market.api.get(people.buyer, "/price-guide", **query)

    stack.admin_insert("local_listings", [comparable(ask_cents=n * 1_000) for n in range(1, 5)])
    early = guide()
    assert (early["basis"], early["low_cents"], early["sample_size"]) == ("insufficient", None, 4)

    stack.admin_insert("local_listings", [comparable(ask_cents=5_000)])
    asking = guide()
    assert (asking["basis"], asking["low_cents"], asking["high_cents"]) == ("asking", 2_000, 4_000)
    assert asking["ask_position"] == "above"

    sales = [
        comparable(status="sold", ask_cents=9_999, sold_for_cents=n * 100) for n in range(1, 6)
    ]
    stack.admin_insert("local_listings", sales)
    sold = guide()
    assert (sold["basis"], sold["low_cents"], sold["high_cents"]) == ("sold", 200, 400)
    assert (sold["paid_cents"], sold["cost_per_wear_cents"]) == (20_000, 5_000)
    refusal = market.api.refused(people.rival, "GET", f"/price-guide?garment_id={garment_id}", 404)
    assert refusal["code"] == "not_found"


# Sales


def test_a_cash_sale_from_first_message_to_both_confirmations(market: Market) -> None:
    api, seller, buyer = market.api, market.people.seller, market.people.buyer
    listing_id = market.list_piece(seller, ask=6_000)
    thread_id = market.start(buyer, listing_id)
    assert market.start(buyer, listing_id) == thread_id
    api.create(seller, f"/threads/{thread_id}/messages", {"body": "Yes, it is."})
    assert api.post(buyer, f"/threads/{thread_id}/read") == {"count": 1}

    market.accepted_offer(buyer, seller, thread_id, 5_000)
    assert market.listing_status(listing_id) == "reserved"
    held = api.get(buyer, f"/threads/{thread_id}")
    assert (held["listing"]["agreed_price_cents"], held["listing"]["sold_for_cents"]) == (
        5_000,
        None,
    )
    assert held["thread"]["can_release"]

    handover_id = market.propose(buyer, thread_id)
    assert api.refused(buyer, "POST", f"/handovers/{handover_id}/agree", 403)["code"] == "forbidden"
    api.do(seller, f"/handovers/{handover_id}/agree")
    early = api.refused(seller, "POST", f"/handovers/{handover_id}/no-show", 409)
    assert "agreed time" in early["message"]

    paid = {"payment_method": "cash", "paid_cents": 4_800}
    assert api.post(buyer, f"/handovers/{handover_id}/confirm", paid) == {"state": "agreed"}
    assert api.post(seller, f"/handovers/{handover_id}/confirm", paid) == {"state": "completed"}

    for person in (buyer, seller):
        page = api.get(person, f"/threads/{thread_id}")
        assert page["listing"]["status"] == "sold"
        assert page["listing"]["agreed_price_cents"] == 5_000
        assert page["listing"]["sold_for_cents"] == 4_800
        assert page["handover"]["payment_method"] == "cash"
        assert (page["thread"]["is_closed"], page["thread"]["takes_messages"]) == (True, True)
        assert page["counterpart"]["completed_handovers"] >= 1
    api.create(buyer, f"/threads/{thread_id}/messages", {"body": "Thank you!"})


def test_cancelling_keeps_an_accepted_offer_until_it_is_released(market: Market) -> None:
    api, seller, buyer = market.api, market.people.seller, market.people.buyer
    listing_id = market.list_piece(seller)
    thread_id = market.start(buyer, listing_id)
    market.accepted_offer(buyer, seller, thread_id, 4_500)
    handover_id = market.propose(buyer, thread_id)
    api.do(seller, f"/handovers/{handover_id}/agree")
    refusal = api.refused(seller, "POST", f"/threads/{thread_id}/release", 409)
    assert "Cancel the handover" in refusal["message"]

    api.do(buyer, f"/handovers/{handover_id}/cancel")
    assert market.listing_status(listing_id) == "reserved"
    api.do(seller, f"/threads/{thread_id}/release")
    assert market.listing_status(listing_id) == "live"
    page = api.get(buyer, f"/threads/{thread_id}")
    assert page["listing"]["agreed_price_cents"] is None
    assert not page["thread"]["can_release"]
    again = api.refused(seller, "POST", f"/threads/{thread_id}/release", 409)
    assert "not being held" in again["message"]


def test_a_quiet_buyer_is_released_and_the_second_buyer_takes_over(market: Market) -> None:
    api, people = market.api, market.people
    listing_id = market.list_piece(people.seller)
    quiet = market.start(people.buyer, listing_id)
    waiting = market.start(people.rival, listing_id)
    market.accepted_offer(people.buyer, people.seller, quiet, 5_000)

    offer = {"offer_cents": 5_500}
    late = api.refused(people.rival, "POST", f"/threads/{waiting}/offers", 409, offer)
    assert "held for someone else" in late["message"]
    api.refused(people.rival, "POST", f"/threads/{waiting}/handovers", 409, market.plan())
    api.refused(people.rival, "POST", f"/threads/{quiet}/release", 404)
    assert api.get(people.seller, f"/threads/{waiting}")["listing"]["agreed_price_cents"] is None

    api.do(people.seller, f"/threads/{quiet}/release")
    market.accepted_offer(people.rival, people.seller, waiting, 5_500)
    assert api.get(people.rival, f"/threads/{waiting}")["listing"]["agreed_price_cents"] == 5_500


def test_a_no_show_frees_the_piece_and_is_recorded(market: Market) -> None:
    api, seller = market.api, market.people.seller
    buyer = market.stack.join("late-buyer", age_confirmed_at="2026-01-01T00:00:00+00:00")
    listing_id = market.list_piece(seller)
    thread_id = market.start(buyer, listing_id)
    handover_id = market.propose(buyer, thread_id)
    api.do(seller, f"/handovers/{handover_id}/agree")
    market.stack.admin_update("handovers", handover_id, at="2026-01-01T00:00:00+00:00")
    api.do(seller, f"/handovers/{handover_id}/no-show")
    assert market.listing_status(listing_id) == "live"
    page = api.get(seller, f"/threads/{thread_id}")
    assert page["counterpart"]["no_shows"] == 1
    assert page["handover"]["no_show_by"] == str(buyer.id)


def test_a_new_time_never_gives_up_the_agreed_one(market: Market) -> None:
    api, seller, buyer = market.api, market.people.seller, market.people.buyer
    listing_id = market.list_piece(seller)
    thread_id = market.start(buyer, listing_id)
    plan = market.propose(buyer, thread_id)
    api.do(seller, f"/handovers/{plan}/agree")

    def shown() -> tuple[str, str | None]:
        assert market.listing_status(listing_id) == "handover arranged"
        page = api.get(buyer, f"/threads/{thread_id}")
        assert page["handover"]["state"] == "agreed"
        suggested = page["suggested_handover"]
        return page["handover"]["id"], suggested["id"] if suggested else None

    first = api.create(buyer, f"/handovers/{plan}/reschedule", market.plan())
    assert shown() == (plan, first)
    again = api.refused(seller, "POST", f"/handovers/{plan}/reschedule", 409, market.plan())
    assert "Answer that one first" in again["message"]
    api.do(seller, f"/handovers/{first}/decline")
    assert shown() == (plan, None)

    second = api.create(seller, f"/handovers/{plan}/reschedule", market.plan())
    api.do(buyer, f"/handovers/{second}/agree")
    assert shown() == (second, None)
    old = api.refused(buyer, "POST", f"/handovers/{plan}/confirm", 409, {})
    assert "already been cancelled" in old["message"]


def test_a_retry_sends_once_and_an_offer_can_open_a_conversation(market: Market) -> None:
    api, seller, buyer = market.api, market.people.seller, market.people.buyer
    listing_id = market.list_piece(seller)
    opening = {
        "listing_id": listing_id,
        "offer_cents": 4_000,
        "idempotency_key": str(uuid4()),
    }
    thread_id = api.create(buyer, "/threads", opening)
    assert api.create(buyer, "/threads", opening) == thread_id
    keyed = {"body": "Is it lined?", "idempotency_key": str(uuid4())}
    path = f"/threads/{thread_id}/messages"
    assert api.create(buyer, path, keyed) == api.create(buyer, path, keyed)
    api.refused(buyer, "POST", path, 409, {**keyed, "body": "Something else"})
    messages = api.get(seller, f"/threads/{thread_id}")["messages"]
    assert [(it["kind"], it["offer_cents"]) for it in messages] == [
        ("offer", 4_000),
        ("text", None),
    ]


def test_a_seller_edits_a_listing_until_it_is_held(market: Market) -> None:
    api, stack, seller = market.api, market.stack, market.people.seller
    buyer = market.people.buyer
    listing_id = market.list_piece(seller, ask=5_000)
    thread_id = market.start(buyer, listing_id)
    offer = api.create(buyer, f"/threads/{thread_id}/offers", {"offer_cents": 4_000})
    path = f"/listings/{listing_id}"
    photo = stack.upload(seller, ORIGINALS, f"{uuid4()}.jpg", ORIGINAL_BYTES)
    changes = {
        "ask_cents": 7_000,
        "negotiable": False,
        "title": "Linen jacket",
        "brand": None,
        "condition": "worn",
        "description": "Lined.",
        "size": "12",
        "show_wear_count": False,
        "photo_uris": [photo],
    }
    api.do(seller, path, "PATCH", changes)

    seen = api.get(buyer, path)
    shown = {name: seen["listing"][name] for name in changes.keys() & seen["listing"].keys()}
    assert shown == {name: changes[name] for name in shown}
    assert len(shown) == 7
    assert (seen["listing"]["wear_count"], seen["editing"]) == (None, None)
    assert httpx.get(seen["listing"]["photo_urls"][0]).content == ORIGINAL_BYTES
    editing = api.get(seller, path)["editing"]
    assert [it["uri"] for it in editing["photos"]] == [photo]
    assert not editing["show_wear_count"]

    messages = api.get(buyer, f"/threads/{thread_id}")["messages"]
    assert messages[-1]["offer_status"] == "pending"
    api.refused(buyer, "PATCH", path, 403, {"size": "8"})
    foreign = stack.upload(buyer, ORIGINALS, f"{uuid4()}.jpg", ORIGINAL_BYTES)
    api.refused(seller, "PATCH", path, 422, {"photo_uris": [foreign]})
    api.do(seller, f"/offers/{offer}/accept")
    held = api.refused(seller, "PATCH", path, 409, {"ask_cents": 1})
    assert "being held" in held["message"]


def test_a_seller_pages_through_their_own_listings(market: Market) -> None:
    api = market.api
    seller = market.stack.join(
        "own-shelf", suburb="Norwood", age_confirmed_at="2026-01-01T00:00:00+00:00"
    )
    first, second = market.list_piece(seller), market.list_piece(seller)
    api.do(seller, f"/listings/{first}/withdraw")
    page = api.get(seller, "/listings/mine", limit=1)
    assert ([it["id"] for it in page["listings"]], page["total"]) == ([second], 2)
    rest = api.get(seller, "/listings/mine", limit=1, offset=page["next_offset"])
    assert ([it["id"] for it in rest["listings"]], rest["next_offset"]) == ([first], None)
    gone = api.get(seller, "/listings/mine", status=["withdrawn", "sold"])
    assert [it["id"] for it in gone["listings"]] == [first]


def test_a_saved_suburb_is_the_centre_of_the_next_search(market: Market) -> None:
    api, person = market.api, market.stack.join("mover", suburb="Unley")
    saved = api.put(person, "/profile/suburb", {"suburb": "st peters, SA"})
    assert saved["name"] == "St Peters"
    assert api.get(person, "/listings/nearby")["centre"]["suburb"] == "St Peters"
    row = market.stack.admin_select(
        "profiles", "suburb,suburb_lat,suburb_lng,local_name", user_id=f"eq.{person.id}"
    )[0]
    assert (row["suburb"], row["suburb_lat"], row["suburb_lng"]) == (
        "st peters",
        saved["lat"],
        saved["lng"],
    )
    assert row["local_name"]
    api.refused(person, "PUT", "/profile/suburb", 422, {"suburb": "Sydney"})
    market.stack.admin_delete("profiles", "user_id", [str(person.id)])
    assert api.put(person, "/profile/suburb", {"suburb": "Norwood"})["postcode"] == "5067"


# Safety


def test_blocking_hides_each_person_from_the_other(market: Market) -> None:
    api, stack, seller = market.api, market.stack, market.people.seller
    blocked = stack.join("blocked", age_confirmed_at="2026-01-01T00:00:00+00:00")
    paths = upload_both(stack, seller)
    size = f"size {uuid4().hex[:8]}"
    listing_id = market.list_piece(seller, photo_uris=paths, size=size)
    second_id = market.list_piece(seller, size=size)
    thread_id = market.start(blocked, listing_id)
    assert stack.storage_status(blocked, ORIGINALS, paths[0]) == 200

    api.do(seller, f"/blocks/{blocked.id}", "PUT")
    hidden = api.get(blocked, "/listings/nearby", size=size)
    assert (hidden["listings"], hidden["suburbs"], hidden["total"]) == ([], [], 0)
    api.refused(blocked, "GET", f"/listings/{listing_id}", 404)
    api.refused(blocked, "POST", "/threads", 404, {"listing_id": second_id, "message": "Hello"})
    body = {"body": "Why?"}
    refusal = api.refused(blocked, "POST", f"/threads/{thread_id}/messages", 409, body)
    assert refusal["message"] == "This conversation is closed."
    assert stack.storage_status(blocked, ORIGINALS, paths[0]) != 200
    page = api.get(blocked, f"/threads/{thread_id}")
    assert page["counterpart"]["completed_handovers"] is None
    assert [person["user_id"] for person in api.get(seller, "/blocks")] == [str(blocked.id)]

    api.do(seller, f"/blocks/{blocked.id}", "DELETE")
    assert len(nearby_ids(api, blocked, size=size)) == 2


@pytest.mark.parametrize(
    ("profile", "born", "code"),
    [
        ({}, None, "age_check_required"),
        ({"age_declined_at": "2026-01-01T00:00:00+00:00"}, None, "age_restricted"),
        ({"age_confirmed_at": "2026-01-01T00:00:00+00:00"}, "2012-01-01", "age_restricted"),
    ],
)
def test_nobody_trades_before_they_show_they_are_an_adult(
    market: Market, profile: dict[str, str], born: str | None, code: str
) -> None:
    young = market.stack.join("young", born=born, **profile)
    body = {"garment_id": str(market.stack.garment(young)), "ask_cents": 1_000, "condition": "good"}
    assert market.api.refused(young, "POST", "/listings", 403, body)["code"] == code
    listing_id = market.list_piece(market.people.seller)
    opening = {"listing_id": listing_id, "message": "Hello"}
    assert market.api.refused(young, "POST", "/threads", 403, opening)["code"] == code
    assert market.api.get(young, f"/listings/{listing_id}")["is_mine"] is False


def test_private_values_never_reach_somebody_else(market: Market) -> None:
    """Give every private value a number that appears nowhere else, then look for it."""
    api, stack, people = market.api, market.stack, market.people
    garment_id = stack.garment(people.seller, wear_count=73_331)
    size = f"size {uuid4().hex[:8]}"
    body = {
        "garment_id": str(garment_id),
        "ask_cents": 5_000,
        "condition": "good",
        "show_wear_count": False,
        "size": size,
    }
    listing_id = api.create(people.seller, "/listings", body)
    stack.admin_update("local_listings", listing_id, lat=-34.921357, lng=138.631357)
    winner, loser = market.start(people.buyer, listing_id), market.start(people.rival, listing_id)

    def seen_by(person: Person, *paths: str) -> list[Any]:
        return [api.get(person, path) for path in paths]

    def search(person: Person) -> Any:
        return api.get(person, "/listings/nearby", size=size)

    listing = f"/listings/{listing_id}"
    secrets = {73_331, -34.921357, 138.631357, 4_321, 4_123}
    pages = [search(people.buyer), search(people.rival)]
    assert all(len(page["listings"]) == 1 for page in pages)
    pages += seen_by(people.buyer, listing, f"/threads/{winner}", "/threads")

    market.accepted_offer(people.buyer, people.seller, winner, 4_321)
    pages += seen_by(people.rival, listing, f"/threads/{loser}", "/threads")
    handover_id = market.propose(people.buyer, winner)
    api.do(people.seller, f"/handovers/{handover_id}/agree")
    for person in (people.buyer, people.seller):
        api.post(person, f"/handovers/{handover_id}/confirm", {"paid_cents": 4_123})
    pages += seen_by(people.rival, listing, f"/threads/{loser}", "/threads")

    assert not numbers_in(pages) & secrets
    assert not [price for price in ("4321", "4123", "43.21", "41.23") if price in bodies_in(pages)]
    for page in pages:
        shown = page["listings"] if isinstance(page, dict) and "listings" in page else page
        assert not keys_in(shown) & {"lat", "lng", "display_lat", "display_lng"}

    sale = api.get(people.buyer, f"/threads/{winner}")["listing"]
    assert (sale["agreed_price_cents"], sale["sold_for_cents"]) == (4_321, 4_123)
    own = numbers_in(seen_by(people.seller, listing, f"/threads/{winner}"))
    assert own & secrets == {73_331, 4_321, 4_123}
    api.refused(stack.join("stranger"), "GET", listing, 404)


def test_the_api_refuses_a_missing_or_altered_token(api: Api, people: People) -> None:
    assert api.http.get("/v1/threads").status_code == 401
    altered = Person(UUID(int=0), "altered", people.buyer.token[:-4] + "AAAA")
    assert api.refused(altered, "GET", "/threads", 401)["code"] == "unauthenticated"

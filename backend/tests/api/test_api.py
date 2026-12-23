"""The HTTP contract, with services held in memory and Supabase Auth mocked."""

import json
import logging
import time
from collections.abc import Iterator
from typing import Any
from uuid import UUID, uuid4

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from jwt.algorithms import ECAlgorithm

from garderobe.api.app import build_app
from garderobe.api.auth import Caller
from garderobe.api.container import Container, Services
from garderobe.config import Settings
from garderobe.domain.listing import ListingStatus
from garderobe.domain.people import LocalProfile
from tests.builders import BUYER, GARMENT, LISTING, OTHER_BUYER, SELLER, a_listing
from tests.memory import World

BASE = "https://project.supabase.test"
KEY = ec.generate_private_key(ec.SECP256R1())
STRANGER_KEY = ec.generate_private_key(ec.SECP256R1())
SHARED_SECRET_TOKEN = jwt.encode({"sub": str(BUYER)}, "s" * 32, algorithm="HS256")


def settings() -> Settings:
    return Settings.model_validate({"supabase_url": BASE, "supabase_anon_key": "anon"})


class AuthServer:
    """Answers for Supabase Auth, and counts how often it is asked."""

    def __init__(self) -> None:
        self.key_requests = 0
        self.user_requests = 0
        self.keys_available = True
        self.user_metadata: Any = {}

    def answer(self, request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("jwks.json"):
            self.key_requests += 1
            if not self.keys_available:
                return httpx.Response(503)
            public = json.loads(ECAlgorithm.to_jwk(KEY.public_key()))
            return httpx.Response(200, json={"keys": [{**public, "kid": "k1", "alg": "ES256"}]})
        self.user_requests += 1
        if request.headers["authorization"] == f"Bearer {SHARED_SECRET_TOKEN}":
            return httpx.Response(200, json={"id": str(BUYER), "user_metadata": self.user_metadata})
        return httpx.Response(401, json={"msg": "invalid JWT"})


def token(user_id: UUID, *, key: Any = KEY, kid: str = "k1", **claims: Any) -> str:
    payload = {
        "sub": str(user_id),
        "aud": "authenticated",
        "iss": f"{BASE}/auth/v1",
        "exp": int(time.time()) + 600,
        **claims,
    }
    return jwt.encode(payload, key, algorithm="ES256", headers={"kid": kid})


class MemoryContainer(Container):
    """The real container, apart from where the services keep their data."""

    def __init__(self, world: World, auth: AuthServer) -> None:
        super().__init__(settings(), transport=httpx.MockTransport(auth.answer))
        self._world = world

    def services_for(self, caller: Caller) -> Services:
        if caller.born:
            self._world.born[caller.user_id] = caller.born
        return self._world.as_user(caller.user_id)


@pytest.fixture
def auth() -> AuthServer:
    return AuthServer()


@pytest.fixture
def client(world: World, auth: AuthServer) -> Iterator[TestClient]:
    app = build_app(settings(), MemoryContainer(world, auth))
    with TestClient(app, raise_server_exceptions=False) as test_client:
        yield test_client


def as_user(user_id: UUID) -> dict[str, str]:
    return {"Authorization": f"Bearer {token(user_id)}"}


def assert_error(response: httpx.Response, status: int, code: str) -> str:
    assert response.status_code == status
    body = response.json()
    assert set(body) == {"error"}
    assert set(body["error"]) == {"code", "message"}
    assert body["error"]["code"] == code
    return str(body["error"]["message"])


# Authentication


def test_health_is_open_and_everything_else_is_not(client: TestClient) -> None:
    assert client.get("/health").json() == {"status": "ok"}
    for route in ("/v1/suburbs", "/v1/threads", "/v1/blocks", f"/v1/listings/{LISTING}"):
        assert_error(client.get(route), 401, "unauthenticated")


def test_signing_keys_are_fetched_once(client: TestClient, auth: AuthServer) -> None:
    for _ in range(3):
        assert client.get("/v1/suburbs", headers=as_user(BUYER)).status_code == 200
    assert (auth.key_requests, auth.user_requests) == (1, 0)


@pytest.mark.parametrize(
    "bad",
    [
        "not-a-token",
        token(BUYER, key=STRANGER_KEY),
        token(BUYER, exp=int(time.time()) - 600),
        token(BUYER, aud="anon"),
        token(BUYER, iss="https://elsewhere.test/auth/v1"),
        token(BUYER, kid="unknown"),
        token(BUYER, sub="not-a-uuid"),
    ],
    ids=["garbage", "forged", "expired", "audience", "issuer", "unknown-key", "subject"],
)
def test_bad_tokens_are_refused(client: TestClient, bad: str) -> None:
    response = client.get("/v1/suburbs", headers={"Authorization": f"Bearer {bad}"})
    assert_error(response, 401, "unauthenticated")


def test_a_shared_secret_token_falls_back_to_supabase(client: TestClient, auth: AuthServer) -> None:
    headers = {"Authorization": f"Bearer {SHARED_SECRET_TOKEN}"}
    assert client.get("/v1/suburbs", headers=headers).status_code == 200
    assert auth.user_requests == 1


def test_missing_keys_fall_back_to_supabase(client: TestClient, auth: AuthServer) -> None:
    auth.keys_available = False
    assert client.get("/v1/suburbs", headers=as_user(BUYER)).status_code == 401
    assert auth.user_requests == 1


# Routes


def test_suburbs(client: TestClient) -> None:
    response = client.get("/v1/suburbs", params={"q": "norw"}, headers=as_user(BUYER))
    assert response.json() == [
        {"name": "Norwood", "postcode": "5067", "lat": -34.9203, "lng": 138.6295}
    ]


def test_nearby_never_places_a_single_listing(client: TestClient) -> None:
    body = client.get("/v1/listings/nearby", headers=as_user(BUYER)).json()
    assert set(body) == {
        "listings",
        "suburbs",
        "centre",
        "radius_km",
        "total",
        "next_offset",
    }
    assert body["radius_km"] == 30
    assert body["centre"]["suburb"] == "Unley"
    assert body["suburbs"] == [{"name": "Norwood", "lat": -34.9203, "lng": 138.6295, "count": 1}]
    listing = body["listings"][0]
    assert not {"lat", "lng", "display_lat", "display_lng"} & set(listing)
    assert listing["photo_urls"][0].startswith("https://")


def test_nearby_takes_a_page_and_a_suburb(client: TestClient) -> None:
    headers = as_user(BUYER)
    page = client.get("/v1/listings/nearby?limit=1&suburb=Norwood", headers=headers).json()
    assert (page["total"], page["next_offset"], len(page["listings"])) == (1, None, 1)
    past = client.get("/v1/listings/nearby?offset=5&suburb=glenelg", headers=headers).json()
    assert (past["total"], past["next_offset"], past["listings"]) == (0, None, [])
    assert past["suburbs"][0]["count"] == 1
    for query in ("limit=0", "limit=201", "offset=-1", "offset=9999999999"):
        refused = client.get(f"/v1/listings/nearby?{query}", headers=headers)
        assert_error(refused, 422, "invalid")


def test_listing_detail_hides_a_private_wear_count(client: TestClient, world: World) -> None:
    world.listings[LISTING] = a_listing(show_wear_count=False)
    buyer = client.get(f"/v1/listings/{LISTING}", headers=as_user(BUYER)).json()
    seller = client.get(f"/v1/listings/{LISTING}", headers=as_user(SELLER)).json()
    assert set(buyer) == {
        "listing",
        "seller",
        "my_thread_id",
        "is_mine",
        "removed_after_report",
        "editing",
    }
    assert (buyer["listing"]["wear_count"], seller["listing"]["wear_count"]) == (None, 4)
    assert "paid" not in json.dumps(buyer)


def test_only_the_seller_learns_that_a_report_took_a_listing_down(
    client: TestClient, world: World
) -> None:
    world.listings[LISTING] = a_listing(status=ListingStatus.WITHDRAWN)
    world.removed.add(LISTING)
    path = f"/v1/listings/{LISTING}"
    assert client.get(path, headers=as_user(SELLER)).json()["removed_after_report"] is True
    assert client.get(path, headers=as_user(BUYER)).json()["removed_after_report"] is False
    shelf = client.get("/v1/listings/mine", headers=as_user(SELLER)).json()
    assert [item["removed_after_report"] for item in shelf["listings"]] == [True]


def test_price_guide_is_for_the_owner_only(client: TestClient) -> None:
    params = {"garment_id": str(GARMENT), "ask_cents": "6000"}
    body = client.get("/v1/price-guide", params=params, headers=as_user(SELLER)).json()
    assert (body["basis"], body["low_cents"], body["paid_cents"]) == ("insufficient", None, 20000)
    assert body["cost_per_wear_cents"] == 5000
    refused = client.get("/v1/price-guide", params=params, headers=as_user(BUYER))
    assert_error(refused, 404, "not_found")


def test_a_whole_sale_with_two_buyers(client: TestClient) -> None:
    buyer, other, seller = as_user(BUYER), as_user(OTHER_BUYER), as_user(SELLER)

    def post(path: str, headers: dict[str, str], body: Any = None) -> httpx.Response:
        response: httpx.Response = client.post(f"/v1{path}", headers=headers, json=body)
        return response

    opening = {"listing_id": str(LISTING), "message": "Hello"}
    first = post("/threads", buyer, opening).json()["id"]
    second = post("/threads", other, opening).json()["id"]
    offer = post(f"/threads/{first}/offers", buyer, {"offer_cents": 5000})
    assert offer.status_code == 201
    assert post(f"/offers/{offer.json()['id']}/accept", seller).status_code == 204
    late = post(f"/threads/{second}/offers", other, {"offer_cents": 7000})
    assert "someone else" in assert_error(late, 409, "conflict")

    plan = {"place_name": "Hall", "place_suburb": "Norwood", "at": "2030-01-01T10:00:00+10:30"}
    handover = post(f"/threads/{first}/handovers", buyer, plan).json()["id"]
    assert_error(post(f"/handovers/{handover}/agree", buyer), 403, "forbidden")
    assert post(f"/handovers/{handover}/agree", seller).status_code == 204
    paid = {"payment_method": "cash", "paid_cents": 5000}
    assert post(f"/handovers/{handover}/confirm", buyer, paid).json() == {"state": "agreed"}
    assert post(f"/handovers/{handover}/confirm", seller, {}).json() == {"state": "completed"}

    detail = client.get(f"/v1/threads/{first}", headers=buyer).json()
    plans = {"handover", "suggested_handover"}
    assert set(detail) == {"thread", "listing", "counterpart", "messages", *plans}
    assert detail["thread"]["is_closed"]
    assert detail["thread"]["takes_messages"]
    assert detail["listing"]["status"] == "sold"
    assert detail["listing"]["agreed_price_cents"] == detail["listing"]["sold_for_cents"] == 5000
    assert not detail["thread"]["can_release"]
    assert_error(post(f"/threads/{first}/release", seller), 409, "conflict")
    losing = client.get(f"/v1/threads/{second}", headers=other).json()["listing"]
    assert (losing["agreed_price_cents"], losing["sold_for_cents"]) == (None, None)
    assert detail["handover"]["confirmed_by_me"]
    assert detail["messages"][0]["is_mine"]
    assert_error(client.get(f"/v1/threads/{first}", headers=other), 404, "not_found")
    assert len(client.get("/v1/threads", headers=seller).json()) == 2
    assert post(f"/threads/{first}/read", seller).json()["count"] >= 1


def test_either_person_releases_a_reservation(client: TestClient, world: World) -> None:
    buyer, seller = as_user(BUYER), as_user(SELLER)
    opening = {"listing_id": str(LISTING), "message": "Hello"}
    thread = client.post("/v1/threads", headers=buyer, json=opening).json()["id"]
    offer = client.post(
        f"/v1/threads/{thread}/offers", headers=buyer, json={"offer_cents": 5000}
    ).json()["id"]
    client.post(f"/v1/offers/{offer}/accept", headers=seller)
    assert client.get(f"/v1/threads/{thread}", headers=seller).json()["thread"]["can_release"]
    assert client.post(f"/v1/threads/{thread}/release", headers=seller).status_code == 204
    assert world.listings[LISTING].status is ListingStatus.LIVE


def test_listing_creation_and_blocks(client: TestClient) -> None:
    body = {"garment_id": str(GARMENT), "ask_cents": 6000, "condition": "like new"}
    created = client.post("/v1/listings", json=body, headers=as_user(SELLER))
    assert created.status_code == 201
    path = f"/v1/listings/{created.json()['id']}/withdraw"
    withdrawn = client.post(path, headers=as_user(SELLER))
    assert (withdrawn.status_code, withdrawn.content) == (204, b"")
    assert client.put(f"/v1/blocks/{SELLER}", headers=as_user(BUYER)).status_code == 204
    assert len(client.get("/v1/blocks", headers=as_user(BUYER)).json()) == 1
    assert client.delete(f"/v1/blocks/{SELLER}", headers=as_user(BUYER)).status_code == 204


def test_a_retry_with_the_same_key_sends_once(client: TestClient, world: World) -> None:
    buyer = as_user(BUYER)
    opening = {
        "listing_id": str(LISTING),
        "offer_cents": 5000,
        "idempotency_key": str(uuid4()),
    }
    replies = [client.post("/v1/threads", headers=buyer, json=opening) for _ in range(2)]
    assert [reply.status_code for reply in replies] == [201, 201]
    thread = replies[0].json()["id"]
    assert replies[1].json()["id"] == thread
    bodies: dict[str, dict[str, Any]] = {
        "messages": {"body": "Hi"},
        "offers": {"offer_cents": 5100},
    }
    for path, body in bodies.items():
        keyed = {**body, "idempotency_key": str(uuid4())}
        url = f"/v1/threads/{thread}/{path}"
        first, second = (client.post(url, headers=buyer, json=keyed).json() for _ in range(2))
        assert first == second
    assert len(world.messages) == 3
    bad = {"listing_id": str(LISTING), "message": "Hi", "idempotency_key": "again"}
    assert_error(client.post("/v1/threads", headers=buyer, json=bad), 422, "invalid")
    empty = {"listing_id": str(LISTING)}
    assert_error(client.post("/v1/threads", headers=buyer, json=empty), 422, "invalid")


def test_a_suggested_time_sits_beside_the_agreed_plan(client: TestClient) -> None:
    buyer, seller = as_user(BUYER), as_user(SELLER)
    opening = {"listing_id": str(LISTING), "message": "Hello"}
    thread = client.post("/v1/threads", headers=buyer, json=opening).json()["id"]
    plan = {"place_name": "Hall", "place_suburb": "Norwood", "at": "2030-01-01T10:00:00+10:30"}
    first = client.post(f"/v1/threads/{thread}/handovers", headers=buyer, json=plan).json()["id"]
    client.post(f"/v1/handovers/{first}/agree", headers=seller)
    later = {**plan, "at": "2030-01-02T10:00:00+10:30"}
    change = client.post(f"/v1/handovers/{first}/reschedule", headers=buyer, json=later)
    assert change.status_code == 201
    page = client.get(f"/v1/threads/{thread}", headers=seller).json()
    assert (page["handover"]["id"], page["handover"]["state"]) == (first, "agreed")
    assert page["suggested_handover"]["id"] == change.json()["id"]
    assert not page["thread"]["can_release"]


def test_a_seller_edits_a_live_listing(client: TestClient, world: World) -> None:
    seller, url = as_user(SELLER), f"/v1/listings/{LISTING}"
    changed = client.patch(url, headers=seller, json={"ask_cents": 7000, "size": None})
    assert (changed.status_code, changed.content) == (204, b"")
    assert (world.listings[LISTING].ask.cents, world.listings[LISTING].size) == (7000, None)
    bad: list[dict[str, Any]] = [{}, {"title": None}, {"ask_cents": None}, {"status": "sold"}]
    for body in bad:
        assert_error(client.patch(url, headers=seller, json=body), 422, "invalid")
    assert_error(client.patch(url, headers=as_user(BUYER), json={"size": "8"}), 403, "forbidden")

    mine = client.get(url, headers=seller).json()["editing"]
    assert mine["show_wear_count"] is True
    assert mine["photos"][0]["uri"] == f"{SELLER}/a.jpg"
    assert mine["photos"][0]["url"].startswith("https://")
    assert client.get(url, headers=as_user(BUYER)).json()["editing"] is None


def test_a_seller_lists_their_own_listings(client: TestClient, world: World) -> None:
    sold = a_listing(id=uuid4(), status=ListingStatus.SOLD)
    world.listings[sold.id] = sold
    seller = as_user(SELLER)
    page = client.get("/v1/listings/mine", params={"limit": 1}, headers=seller).json()
    assert set(page) == {"listings", "total", "next_offset"}
    assert (len(page["listings"]), page["total"], page["next_offset"]) == (1, 2, 1)
    filters = {"status": ["sold", "withdrawn"]}
    chosen = client.get("/v1/listings/mine", params=filters, headers=seller).json()
    assert [item["status"] for item in chosen["listings"]] == ["sold"]
    odd = client.get("/v1/listings/mine", params={"status": "gone"}, headers=seller)
    assert_error(odd, 422, "invalid")


def test_a_person_sets_their_suburb(client: TestClient) -> None:
    url, person = "/v1/profile/suburb", as_user(OTHER_BUYER)
    saved = client.put(url, headers=person, json={"suburb": "norwood"}).json()
    assert saved == {"name": "Norwood", "postcode": "5067", "lat": -34.9203, "lng": 138.6295}
    refused = client.put(url, headers=person, json={"suburb": "Sydney"})
    assert "closest suburb" in assert_error(refused, 422, "invalid")


# Age


MESSAGE = {"listing_id": str(LISTING), "message": "Hello"}
YOUNG = {"date_of_birth": f"{time.gmtime().tm_year - 17}-01-01"}


def test_an_unanswered_age_check_has_its_own_code(client: TestClient, world: World) -> None:
    world.profiles[BUYER] = LocalProfile(BUYER, "Unley")
    response = client.post("/v1/threads", json=MESSAGE, headers=as_user(BUYER))
    assert "18 or over" in assert_error(response, 403, "age_check_required")
    assert client.get("/v1/listings/nearby", headers=as_user(BUYER)).status_code == 200


def test_a_young_birth_date_in_the_token_refuses(client: TestClient) -> None:
    headers = {"Authorization": f"Bearer {token(BUYER, user_metadata=YOUNG)}"}
    response = client.post("/v1/threads", json=MESSAGE, headers=headers)
    assert "18" in assert_error(response, 403, "age_restricted")


def test_the_fallback_reads_the_same_birth_date(client: TestClient, auth: AuthServer) -> None:
    auth.user_metadata = YOUNG
    headers = {"Authorization": f"Bearer {SHARED_SECRET_TOKEN}"}
    response = client.post("/v1/threads", json=MESSAGE, headers=headers)
    assert_error(response, 403, "age_restricted")


@pytest.mark.parametrize("metadata", [None, "text", {}, {"date_of_birth": "unknown"}])
def test_an_unreadable_birth_date_leaves_the_confirmation(
    client: TestClient, metadata: Any
) -> None:
    headers = {"Authorization": f"Bearer {token(BUYER, user_metadata=metadata)}"}
    assert client.post("/v1/threads", json=MESSAGE, headers=headers).status_code == 201


# Errors, limits and request IDs


@pytest.mark.parametrize(
    "change",
    [
        {"ask_cents": -1},
        {"ask_cents": 12.5},
        {"condition": "perfect"},
        {"unexpected": True},
        {"garment_id": "nope"},
    ],
)
def test_invalid_bodies_are_refused_without_an_echo(
    client: TestClient, change: dict[str, Any]
) -> None:
    body = {"garment_id": str(GARMENT), "ask_cents": 6000, "condition": "good", **change}
    response = client.post("/v1/listings", json=body, headers=as_user(SELLER))
    message = assert_error(response, 422, "invalid")
    assert "perfect" not in message
    assert "nope" not in message


def test_a_handover_time_needs_a_zone(client: TestClient) -> None:
    plan = {"place_name": "Hall", "place_suburb": "Norwood", "at": "2030-01-01T10:00:00"}
    response = client.post(f"/v1/threads/{uuid4()}/handovers", json=plan, headers=as_user(BUYER))
    assert_error(response, 422, "invalid")


def test_unknown_paths_use_the_same_shape(client: TestClient) -> None:
    assert_error(client.get("/v1/nothing"), 404, "not_found")
    assert_error(client.get("/docs"), 404, "not_found")


def test_the_eleventh_report_in_an_hour_is_limited(client: TestClient) -> None:
    path, body = f"/v1/listings/{LISTING}/report", {"reason": "Not real"}
    for _ in range(10):
        assert client.post(path, json=body, headers=as_user(BUYER)).status_code == 204
    limited = client.post(path, json=body, headers=as_user(BUYER))
    assert_error(limited, 429, "rate_limited")
    assert int(limited.headers["retry-after"]) > 0
    assert client.post(path, json=body, headers=as_user(OTHER_BUYER)).status_code == 204


def test_request_ids_are_kept_when_safe(client: TestClient) -> None:
    kept = client.get("/health", headers={"X-Request-ID": "abc-12345678"})
    replaced = client.get("/health", headers={"X-Request-ID": "bad id!"})
    assert kept.headers["x-request-id"] == "abc-12345678"
    assert len(replaced.headers["x-request-id"]) == 32


def test_an_unexpected_failure_reveals_nothing(
    client: TestClient, world: World, caplog: pytest.LogCaptureFixture
) -> None:
    world.listings = None  # type: ignore[assignment]
    with caplog.at_level(logging.CRITICAL):
        response = client.get("/v1/listings/nearby", headers=as_user(BUYER))
    assert "NoneType" not in assert_error(response, 500, "internal")
    assert response.headers["x-request-id"]

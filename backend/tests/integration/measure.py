"""Measures the three busiest reads against a local stack.

Run it with `uv run python -m tests.integration.measure`, using the same three variables as the
integration suite. It adds 2,000 listings to the local database, so reset the stack afterwards.
"""

from __future__ import annotations

import asyncio
import logging
import statistics
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import httpx

from garderobe.api.app import build_app
from garderobe.api.container import Container
from garderobe.domain.suburbs import SuburbDirectory
from tests.integration.stack import CUTOUTS, ORIGINALS, LocalStack, Person

LISTINGS = 2_000
MESSAGES = 200
WARM_UP = 5
RUNS = 100
CONFIRMED = {"age_confirmed_at": "2026-01-01T00:00:00+00:00"}


class CountingTransport(httpx.AsyncHTTPTransport):
    """Counts the calls that the API makes to Supabase."""

    def __init__(self) -> None:
        super().__init__(
            limits=httpx.Limits(max_connections=100, max_keepalive_connections=40), retries=1
        )
        self.calls: list[str] = []

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        self.calls.append(request.url.path)
        return await super().handle_async_request(request)


def seed(stack: LocalStack) -> tuple[Person, str, str]:
    """Spread the listings over every suburb, and give one buyer a long conversation."""
    seller = stack.join("seller", **CONFIRMED)
    buyer = stack.join("buyer", suburb="Adelaide", **CONFIRMED)

    def upload(index: int) -> list[str]:
        return [
            stack.upload(seller, ORIGINALS, f"{index}.jpg", b"photo"),
            stack.upload(seller, CUTOUTS, f"draft-crops/{index}/a.jpg", b"photo"),
        ]

    with ThreadPoolExecutor(8) as pool:
        photos = list(pool.map(upload, range(LISTINGS)))
    suburbs = SuburbDirectory.adelaide().search("")
    pieces = [str(uuid4()) for _ in range(LISTINGS)]
    listings: list[dict[str, Any]] = []
    for index, piece in enumerate(pieces):
        suburb = suburbs[index % len(suburbs)]
        row = stack.listing_row(
            seller,
            uuid4(),
            suburb=suburb.name,
            photo_uris=photos[index],
            ask_cents=1_000 + index,
            size=str(6 + 2 * (index % 6)),
            description="Worn a few times and kept in good condition.",
        )
        listings.append({**row, "piece_id": piece})
    for start in range(0, LISTINGS, 500):
        chunk = slice(start, start + 500)
        garment = {"user_id": str(seller.id), "category": "outerwear", "title": "Wool coat"}
        stack.admin_insert("garments", [{"id": piece, **garment} for piece in pieces[chunk]])
        stack.admin_insert("local_listings", listings[chunk])

    thread_id, listing_id = str(uuid4()), str(listings[0]["id"])
    thread = {"id": thread_id, "listing_id": listing_id}
    stack.admin_insert(
        "threads", [{**thread, "buyer_id": str(buyer.id), "seller_id": str(seller.id)}]
    )
    first = datetime.now(UTC) - timedelta(days=1)
    messages = [
        {
            "thread_id": thread_id,
            "sender_id": str(buyer.id if index % 2 else seller.id),
            "kind": "text",
            "body": f"Message {index}",
            "sent_at": (first + timedelta(minutes=index)).isoformat(),
        }
        for index in range(MESSAGES)
    ]
    stack.admin_insert("messages", messages)
    return buyer, listing_id, thread_id


async def measure(stack: LocalStack) -> list[str]:
    buyer, listing_id, thread_id = seed(stack)
    transport = CountingTransport()
    logging.disable(logging.INFO)
    app = build_app(stack.settings, Container(stack.settings, transport))
    routes = {
        "nearby, first": "/v1/listings/nearby?radius_km=30",
        "nearby, late": "/v1/listings/nearby?radius_km=30&offset=1900",
        "listing": f"/v1/listings/{listing_id}",
        "thread": f"/v1/threads/{thread_id}",
    }
    lines = [f"{'route':<18}{'median ms':>10}{'p95 ms':>9}{'calls':>7}{'KB':>7}"]
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://api.test"
        ) as client,
    ):
        for name, path in routes.items():
            times: list[float] = []
            for run in range(WARM_UP + RUNS):
                transport.calls.clear()
                started = time.perf_counter()
                response = await client.get(path, headers=buyer.headers)
                elapsed = (time.perf_counter() - started) * 1_000
                response.raise_for_status()
                if run >= WARM_UP:
                    times.append(elapsed)
            p95 = statistics.quantiles(times, n=20)[-1]
            size = len(response.content) / 1_024
            lines.append(
                f"{name:<18}{statistics.median(times):>10.1f}{p95:>9.1f}"
                f"{len(transport.calls):>7}{size:>7.0f}"
            )
            lines.append(f"  {', '.join(transport.calls)}")
    return lines


def main() -> None:
    stack = LocalStack.from_environment()
    try:
        sys.stdout.write("\n".join(asyncio.run(measure(stack))) + "\n")
    finally:
        stack.close()


if __name__ == "__main__":
    main()

"""Turns a bare refusal from Postgres into a reason that a person can act on."""

from __future__ import annotations

from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

from garderobe.domain.errors import ConflictError, DomainError, ForbiddenError, NotFoundError
from garderobe.domain.thread import Thread
from garderobe.repositories.protocols import ListingRepository


@asynccontextmanager
async def explained_by(explain: Callable[[], Awaitable[object]]) -> AsyncIterator[None]:
    """Run the change first and look for the reason only when Postgres refuses.

    Postgres enforces every rule, so checking beforehand would add a round trip to each
    successful request. When it does refuse, `explain` loads the record and applies the same
    rule from the domain, which raises the specific message.
    """
    try:
        yield
    except (NotFoundError, ForbiddenError, ConflictError) as refusal:
        try:
            await explain()
        except (NotFoundError, ForbiddenError, ConflictError) as reason:
            raise reason from refusal
        except DomainError:
            raise refusal from None
        raise


async def ensure_listing_available(listings: ListingRepository, thread: Thread) -> None:
    """Explain a refusal that came from the listing rather than from the conversation."""
    listing = await listings.find(thread.listing_id)
    if listing is None:
        raise NotFoundError("This listing is no longer available.")
    listing.ensure_available_to(thread.id)

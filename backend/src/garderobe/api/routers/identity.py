"""The optional ID check, and the signed messages that Next.js forwards from the provider."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Request

from garderobe.api.container import Container
from garderobe.api.dependencies import CurrentCaller, CurrentServices, get_container, limited
from garderobe.api.rate_limits import REMOVE_IDENTITY_CHECK, START_IDENTITY_CHECK
from garderobe.api.schemas import (
    IdentityCheckOut,
    IdentityEventOut,
    IdentitySessionOut,
    StartIdentityCheckBody,
)
from garderobe.domain.errors import InvalidError

MAX_EVENT_BYTES = 64 * 1024

router = APIRouter(prefix="/identity", tags=["identity"])


@router.get("/check")
async def get_identity_check(caller: CurrentCaller, services: CurrentServices) -> IdentityCheckOut:
    return IdentityCheckOut.of(await services.identity.summary(caller.user_id))


@router.post("/checks", dependencies=[Depends(limited(START_IDENTITY_CHECK))])
async def start_identity_check(
    body: StartIdentityCheckBody, caller: CurrentCaller, services: CurrentServices
) -> IdentitySessionOut:
    url = await services.identity.start(caller.user_id, body.consent_version)
    return IdentitySessionOut(url=url)


@router.delete("/check", status_code=204, dependencies=[Depends(limited(REMOVE_IDENTITY_CHECK))])
async def remove_identity_check(caller: CurrentCaller, services: CurrentServices) -> None:
    await services.identity.remove(caller.user_id)


class SignedEvent:
    """The exact bytes that were signed, because a parsed copy would not verify."""

    def __init__(self, payload: bytes, signature: str) -> None:
        self.payload = payload
        self.signature = signature


async def read_signed_event(request: Request) -> SignedEvent:
    payload = bytearray()
    async for chunk in request.stream():
        payload += chunk
        if len(payload) > MAX_EVENT_BYTES:
            raise InvalidError("That message is too large.")
    return SignedEvent(bytes(payload), request.headers.get("stripe-signature", ""))


Event = Annotated[SignedEvent, Depends(read_signed_event)]
Shared = Annotated[Container, Depends(get_container)]


@router.post("/events")
async def decide_identity_event(event: Event, container: Shared) -> IdentityEventOut:
    """Return the decision for Next.js to store, because this service cannot store it."""
    decision = await container.identity_events.decide(event.payload, event.signature)
    return IdentityEventOut.of(decision)


@router.post("/events/redact", status_code=204)
async def redact_identity_event(event: Event, container: Shared) -> None:
    """Erase the provider's copy. Next.js calls this once the decision is stored."""
    await container.identity_events.redact(event.payload, event.signature)

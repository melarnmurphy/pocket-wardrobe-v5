"""Conversations and offers."""

from uuid import UUID

from fastapi import APIRouter, Depends

from garderobe.api.dependencies import CurrentCaller, CurrentServices, limited
from garderobe.api.rate_limits import SEND_MESSAGE, START_THREAD
from garderobe.api.schemas import (
    CountOut,
    CreatedOut,
    MessageBody,
    OfferBody,
    StartThreadBody,
    ThreadDetailOut,
    ThreadSummaryOut,
)
from garderobe.domain.money import Money
from garderobe.domain.offer import OfferResponse

router = APIRouter(tags=["threads"])


@router.get("/threads")
async def list_threads(services: CurrentServices) -> list[ThreadSummaryOut]:
    return ThreadSummaryOut.inbox(await services.conversations.inbox())


@router.post("/threads", status_code=201, dependencies=[Depends(limited(START_THREAD))])
async def start_thread(
    body: StartThreadBody, caller: CurrentCaller, services: CurrentServices
) -> CreatedOut:
    return CreatedOut(
        id=await services.conversations.start(
            caller.user_id,
            body.listing_id,
            body.message,
            offer=Money.priced(body.offer_cents) if body.offer_cents is not None else None,
            key=body.idempotency_key,
        )
    )


@router.get("/threads/{thread_id}")
async def get_thread(
    thread_id: UUID, caller: CurrentCaller, services: CurrentServices
) -> ThreadDetailOut:
    page = await services.conversations.open(caller.user_id, thread_id)
    return ThreadDetailOut.of(page, caller.user_id)


@router.post(
    "/threads/{thread_id}/messages",
    status_code=201,
    dependencies=[Depends(limited(SEND_MESSAGE))],
)
async def send_message(
    thread_id: UUID, body: MessageBody, caller: CurrentCaller, services: CurrentServices
) -> CreatedOut:
    return CreatedOut(
        id=await services.conversations.send(
            caller.user_id, thread_id, body.body, key=body.idempotency_key
        )
    )


@router.post(
    "/threads/{thread_id}/offers",
    status_code=201,
    dependencies=[Depends(limited(SEND_MESSAGE))],
)
async def make_offer(
    thread_id: UUID, body: OfferBody, caller: CurrentCaller, services: CurrentServices
) -> CreatedOut:
    offer_id = await services.conversations.make_offer(
        caller.user_id,
        thread_id,
        Money.priced(body.offer_cents),
        body.body,
        key=body.idempotency_key,
    )
    return CreatedOut(id=offer_id)


@router.post("/threads/{thread_id}/read")
async def mark_thread_read(thread_id: UUID, services: CurrentServices) -> CountOut:
    return CountOut(count=await services.conversations.mark_read(thread_id))


@router.post("/threads/{thread_id}/release", status_code=204)
async def release_reservation(
    thread_id: UUID, caller: CurrentCaller, services: CurrentServices
) -> None:
    await services.conversations.release(caller.user_id, thread_id)


@router.post("/offers/{offer_id}/accept", status_code=204)
async def accept_offer(offer_id: UUID, caller: CurrentCaller, services: CurrentServices) -> None:
    await services.conversations.respond_to_offer(caller.user_id, offer_id, OfferResponse.ACCEPT)


@router.post("/offers/{offer_id}/decline", status_code=204)
async def decline_offer(offer_id: UUID, caller: CurrentCaller, services: CurrentServices) -> None:
    await services.conversations.respond_to_offer(caller.user_id, offer_id, OfferResponse.DECLINE)


@router.post("/offers/{offer_id}/withdraw", status_code=204)
async def withdraw_offer(offer_id: UUID, caller: CurrentCaller, services: CurrentServices) -> None:
    await services.conversations.withdraw_offer(caller.user_id, offer_id)

"""Handovers."""

from uuid import UUID

from fastapi import APIRouter, Depends

from garderobe.api.dependencies import CurrentCaller, CurrentServices, limited
from garderobe.api.rate_limits import PROPOSE_HANDOVER, REPORT_NO_SHOW
from garderobe.api.schemas import ConfirmBody, CreatedOut, HandoverBody, HandoverStateOut
from garderobe.domain.money import Money

router = APIRouter(tags=["handovers"])


@router.post(
    "/threads/{thread_id}/handovers",
    status_code=201,
    dependencies=[Depends(limited(PROPOSE_HANDOVER))],
)
async def propose_handover(
    thread_id: UUID, body: HandoverBody, caller: CurrentCaller, services: CurrentServices
) -> CreatedOut:
    return CreatedOut(
        id=await services.handovers.propose(caller.user_id, thread_id, body.to_sketch())
    )


@router.post(
    "/handovers/{handover_id}/reschedule",
    status_code=201,
    dependencies=[Depends(limited(PROPOSE_HANDOVER))],
)
async def reschedule_handover(
    handover_id: UUID, body: HandoverBody, caller: CurrentCaller, services: CurrentServices
) -> CreatedOut:
    return CreatedOut(
        id=await services.handovers.reschedule(caller.user_id, handover_id, body.to_sketch())
    )


@router.post("/handovers/{handover_id}/agree", status_code=204)
async def agree_handover(
    handover_id: UUID, caller: CurrentCaller, services: CurrentServices
) -> None:
    await services.handovers.agree(caller.user_id, handover_id)


@router.post("/handovers/{handover_id}/decline", status_code=204)
async def decline_handover(
    handover_id: UUID, caller: CurrentCaller, services: CurrentServices
) -> None:
    await services.handovers.decline(caller.user_id, handover_id)


@router.post("/handovers/{handover_id}/cancel", status_code=204)
async def cancel_handover(
    handover_id: UUID, caller: CurrentCaller, services: CurrentServices
) -> None:
    await services.handovers.cancel(caller.user_id, handover_id)


@router.post(
    "/handovers/{handover_id}/no-show",
    status_code=204,
    dependencies=[Depends(limited(REPORT_NO_SHOW))],
)
async def report_no_show(
    handover_id: UUID, caller: CurrentCaller, services: CurrentServices
) -> None:
    await services.handovers.report_no_show(caller.user_id, handover_id)


@router.post("/handovers/{handover_id}/confirm")
async def confirm_handover(
    handover_id: UUID, body: ConfirmBody, caller: CurrentCaller, services: CurrentServices
) -> HandoverStateOut:
    paid = Money.priced(body.paid_cents) if body.paid_cents is not None else None
    state = await services.handovers.confirm(caller.user_id, handover_id, body.payment_method, paid)
    return HandoverStateOut(state=state)

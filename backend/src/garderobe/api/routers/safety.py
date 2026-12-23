"""Blocked people."""

from uuid import UUID

from fastapi import APIRouter

from garderobe.api.dependencies import CurrentCaller, CurrentServices
from garderobe.api.schemas import BlockedPersonOut

router = APIRouter(tags=["safety"])


@router.get("/blocks")
async def list_blocks(caller: CurrentCaller, services: CurrentServices) -> list[BlockedPersonOut]:
    people = await services.safety.blocked_people(caller.user_id)
    return [BlockedPersonOut.of(person) for person in people]


@router.put("/blocks/{user_id}", status_code=204)
async def block_person(user_id: UUID, caller: CurrentCaller, services: CurrentServices) -> None:
    await services.safety.block(caller.user_id, user_id)


@router.delete("/blocks/{user_id}", status_code=204)
async def unblock_person(user_id: UUID, services: CurrentServices) -> None:
    await services.safety.unblock(user_id)

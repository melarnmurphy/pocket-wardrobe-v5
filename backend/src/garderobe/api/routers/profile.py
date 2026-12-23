"""The signed-in person's own profile."""

from fastapi import APIRouter

from garderobe.api.dependencies import CurrentCaller, CurrentServices
from garderobe.api.schemas import SuburbBody, SuburbOut

router = APIRouter(tags=["profile"])


@router.put("/profile/suburb")
async def set_suburb(
    body: SuburbBody, caller: CurrentCaller, services: CurrentServices
) -> SuburbOut:
    return SuburbOut.of(await services.profiles.move_to(caller.user_id, body.suburb))

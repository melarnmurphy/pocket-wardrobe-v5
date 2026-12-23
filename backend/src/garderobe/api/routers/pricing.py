"""The price guide."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query

from garderobe.api.dependencies import CurrentCaller, CurrentServices
from garderobe.api.schemas import PriceGuideOut
from garderobe.domain.listing import Condition
from garderobe.domain.money import MAX_CENTS, Money

router = APIRouter(tags=["pricing"])


@router.get("/price-guide")
async def get_price_guide(
    caller: CurrentCaller,
    services: CurrentServices,
    garment_id: UUID,
    condition: Condition | None = None,
    ask_cents: Annotated[int | None, Query(ge=0, le=MAX_CENTS)] = None,
) -> PriceGuideOut:
    ask = Money(ask_cents) if ask_cents is not None else None
    guide = await services.pricing.guide(caller.user_id, garment_id, condition, ask)
    return PriceGuideOut.of(guide)

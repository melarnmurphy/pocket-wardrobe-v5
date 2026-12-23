"""The price guide for a piece that the caller owns."""

from __future__ import annotations

from uuid import UUID

from garderobe.domain.errors import NotFoundError
from garderobe.domain.listing import Condition
from garderobe.domain.money import Money
from garderobe.domain.pricing import PriceEstimator, PriceGuide
from garderobe.repositories.protocols import ComparableRepository, GarmentRepository


class PricingService:
    def __init__(
        self,
        *,
        garments: GarmentRepository,
        comparables: ComparableRepository,
        estimator: PriceEstimator,
    ) -> None:
        self._garments = garments
        self._comparables = comparables
        self._estimator = estimator

    async def guide(
        self,
        user_id: UUID,
        garment_id: UUID,
        condition: Condition | None = None,
        ask: Money | None = None,
    ) -> PriceGuide:
        """Guide the owner only, because the answer includes what they paid."""
        garment = await self._garments.find_owned(garment_id, user_id)
        if garment is None:
            raise NotFoundError("That piece could not be found.")
        garment.ensure_owned_by(user_id)
        comparables = await self._comparables.similar_to(garment)
        return self._estimator.estimate(garment, comparables, condition=condition, ask=ask)

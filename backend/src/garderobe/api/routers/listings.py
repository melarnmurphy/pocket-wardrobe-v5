"""Suburbs, the nearby search and listings."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from garderobe.api.dependencies import CurrentCaller, CurrentServices, limited
from garderobe.api.rate_limits import CREATE_LISTING, EDIT_LISTING, REPORT_LISTING
from garderobe.api.schemas import (
    CreatedOut,
    CreateListingBody,
    EditListingBody,
    ListingDetailOut,
    NearbyOut,
    ReportBody,
    ShelfOut,
    SuburbOut,
)
from garderobe.domain.listing import ListingStatus
from garderobe.domain.money import MAX_CENTS, Money
from garderobe.domain.nearby import (
    DEFAULT_PAGE,
    DEFAULT_RADIUS_KM,
    MAX_OFFSET,
    MAX_PAGE,
    MAX_RADIUS_KM,
    MIN_RADIUS_KM,
    NearbySearch,
    NearbySort,
)

router = APIRouter(tags=["listings"])


@router.get("/suburbs")
async def list_suburbs(
    services: CurrentServices, q: Annotated[str, Query(max_length=80)] = ""
) -> list[SuburbOut]:
    return [SuburbOut.of(suburb) for suburb in services.nearby.suburbs(q)]


@router.get("/listings/nearby")
async def search_nearby(
    caller: CurrentCaller,
    services: CurrentServices,
    radius_km: Annotated[int, Query(ge=MIN_RADIUS_KM, le=MAX_RADIUS_KM)] = DEFAULT_RADIUS_KM,
    sort: NearbySort = NearbySort.CLOSEST,
    category: Annotated[str | None, Query(max_length=80)] = None,
    size: Annotated[str | None, Query(max_length=40)] = None,
    max_price_cents: Annotated[int | None, Query(ge=0, le=MAX_CENTS)] = None,
    suburb: Annotated[str | None, Query(max_length=120)] = None,
    limit: Annotated[int, Query(ge=1, le=MAX_PAGE)] = DEFAULT_PAGE,
    offset: Annotated[int, Query(ge=0, le=MAX_OFFSET)] = 0,
) -> NearbyOut:
    search = NearbySearch(
        radius_km=radius_km,
        sort=sort,
        category=category,
        size=size,
        max_price=Money(max_price_cents) if max_price_cents is not None else None,
        suburb=suburb,
        limit=limit,
        offset=offset,
    )
    return NearbyOut.of(await services.nearby.search(caller.user_id, search), caller.user_id)


@router.post("/listings", status_code=201, dependencies=[Depends(limited(CREATE_LISTING))])
async def create_listing(
    body: CreateListingBody, caller: CurrentCaller, services: CurrentServices
) -> CreatedOut:
    return CreatedOut(id=await services.listings.create(caller.user_id, body.to_domain()))


# This comes before the next route, which would read "mine" as an ID.
@router.get("/listings/mine")
async def list_mine(
    services: CurrentServices,
    status: Annotated[list[ListingStatus] | None, Query(max_length=len(ListingStatus))] = None,
    limit: Annotated[int, Query(ge=1, le=MAX_PAGE)] = DEFAULT_PAGE,
    offset: Annotated[int, Query(ge=0, le=MAX_OFFSET)] = 0,
) -> ShelfOut:
    return ShelfOut.of(await services.listings.mine(status or [], limit=limit, offset=offset))


@router.get("/listings/{listing_id}")
async def get_listing(
    listing_id: UUID, caller: CurrentCaller, services: CurrentServices
) -> ListingDetailOut:
    page = await services.listings.view(caller.user_id, listing_id)
    return ListingDetailOut.of(page, caller.user_id)


@router.patch(
    "/listings/{listing_id}",
    status_code=204,
    dependencies=[Depends(limited(EDIT_LISTING))],
)
async def edit_listing(
    listing_id: UUID, body: EditListingBody, caller: CurrentCaller, services: CurrentServices
) -> None:
    await services.listings.edit(caller.user_id, listing_id, body.to_domain())


@router.post("/listings/{listing_id}/withdraw", status_code=204)
async def withdraw_listing(
    listing_id: UUID, caller: CurrentCaller, services: CurrentServices
) -> None:
    await services.listings.withdraw(caller.user_id, listing_id)


@router.post(
    "/listings/{listing_id}/report",
    status_code=204,
    dependencies=[Depends(limited(REPORT_LISTING))],
)
async def report_listing(
    listing_id: UUID, body: ReportBody, caller: CurrentCaller, services: CurrentServices
) -> None:
    await services.safety.report_listing(caller.user_id, listing_id, body.reason)

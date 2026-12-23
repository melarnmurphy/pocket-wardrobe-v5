import pytest

from garderobe.domain.errors import (
    ConflictError,
    DomainError,
    ForbiddenError,
    InvalidError,
    NotFoundError,
)
from garderobe.domain.listing import (
    MAX_PHOTOS,
    Condition,
    ListingChanges,
    ListingRequest,
    ListingStatus,
    NewListing,
    OwnListing,
    PrivateDetails,
    Shelf,
)
from garderobe.domain.money import Money
from garderobe.domain.nearby import NearbyListing, NearbyMatches, NearbyResult, NearbySearch
from garderobe.domain.photos import PhotoPath
from garderobe.domain.suburbs import SuburbDirectory
from tests.builders import BUYER, GARMENT, OTHER_THREAD, SELLER, THREAD, a_garment, a_listing

DIRECTORY = SuburbDirectory.adelaide()
NORWOOD = DIRECTORY.search("norwood")[0]
REQUEST = ListingRequest(garment_id=GARMENT, ask=Money(6_000), condition=Condition.GOOD)


def test_a_new_listing_uses_the_pieces_photos_with_cutouts_first() -> None:
    listing = NewListing.compose(REQUEST, a_garment(), NORWOOD, SELLER)
    assert [photo.value for photo in listing.photos] == [
        f"{SELLER}/draft-crops/s/b.jpg",
        f"{SELLER}/a.jpg",
    ]
    assert listing.size == "10"


@pytest.mark.parametrize(
    ("garment", "error"),
    [
        (a_garment(owner_id=BUYER), NotFoundError),
        (a_garment(is_archived=True), ConflictError),
    ],
)
def test_a_piece_must_be_owned_and_in_the_wardrobe(
    garment: object, error: type[DomainError]
) -> None:
    with pytest.raises(error):
        NewListing.compose(REQUEST, garment, NORWOOD, SELLER)  # type: ignore[arg-type]


def test_a_listing_refuses_someone_elses_photo() -> None:
    request = ListingRequest(
        garment_id=GARMENT,
        ask=Money(1),
        condition=Condition.GOOD,
        photos=(PhotoPath(f"{BUYER}/a.jpg"),),
    )
    with pytest.raises(InvalidError):
        NewListing.compose(request, a_garment(), NORWOOD, SELLER)


def test_hidden_wear_count_is_visible_to_the_seller_only() -> None:
    listing = a_listing(show_wear_count=False)
    assert listing.visible_wear_count(BUYER) is None
    assert listing.visible_wear_count(SELLER) == 4


def test_only_a_live_listing_can_be_messaged() -> None:
    a_listing().ensure_can_be_messaged_by(BUYER)
    with pytest.raises(ForbiddenError):
        a_listing().ensure_can_be_messaged_by(SELLER)
    for status in set(ListingStatus) - {ListingStatus.LIVE}:
        with pytest.raises(ConflictError):
            a_listing(status=status).ensure_can_be_messaged_by(BUYER)


def test_only_the_seller_can_withdraw_and_never_after_a_sale() -> None:
    a_listing(status=ListingStatus.RESERVED).ensure_can_be_withdrawn_by(SELLER)
    with pytest.raises(ForbiddenError):
        a_listing().ensure_can_be_withdrawn_by(BUYER)
    with pytest.raises(ConflictError, match="already been sold"):
        a_listing(status=ListingStatus.SOLD).ensure_can_be_withdrawn_by(SELLER)


def test_a_reserved_piece_is_held_for_one_conversation() -> None:
    held = a_listing(status=ListingStatus.RESERVED, reserved_for_thread_id=THREAD)
    held.ensure_available_to(THREAD)
    with pytest.raises(ConflictError, match="someone else"):
        held.ensure_available_to(OTHER_THREAD)
    with pytest.raises(ConflictError, match="no longer available"):
        a_listing(status=ListingStatus.WITHDRAWN).ensure_available_to(THREAD)


def test_pins_merge_names_and_leave_out_unknown_suburbs() -> None:
    matches = NearbyMatches((), 0, {"norwood": 2, "Norwood SA": 1, "glenelg": 4, "atlantis": 9})
    result = NearbyResult.build(matches, NearbySearch(), NORWOOD, DIRECTORY)
    assert [(pin.suburb.name, pin.count) for pin in result.pins] == [("Glenelg", 4), ("Norwood", 3)]


@pytest.mark.parametrize(
    ("offset", "returned", "total", "expected"),
    [
        (0, 2, 5, 2),
        (2, 2, 5, 4),
        (4, 1, 5, None),
        (0, 2, 2, None),
        (0, 0, 0, None),
        (9, 0, 5, None),
    ],
)
def test_the_next_offset_is_null_at_the_end(
    offset: int, returned: int, total: int, expected: int | None
) -> None:
    page = NearbyMatches((NearbyListing(a_listing(), 1.0),) * returned, total, {})
    result = NearbyResult.build(page, NearbySearch(limit=2, offset=offset), NORWOOD, DIRECTORY)
    assert (result.next_offset, result.total) == (expected, total)


@pytest.mark.parametrize(("limit", "offset"), [(0, 0), (201, 0), (48, -1), (48, 100_001)])
def test_a_page_has_limits(limit: int, offset: int) -> None:
    with pytest.raises(InvalidError):
        NearbySearch(limit=limit, offset=offset)


@pytest.mark.parametrize("radius", [4, 101])
def test_radius_has_limits(radius: int) -> None:
    with pytest.raises(InvalidError):
        NearbySearch(radius_km=radius)


def test_changes_keep_a_cleared_field_apart_from_an_untouched_one() -> None:
    changes = ListingChanges(size=" ", description=" Lined. ").validated_for(SELLER)
    assert changes.chosen() == {"size": None, "description": "Lined."}


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        (ListingChanges(), "Choose something"),
        (ListingChanges(title="  "), "cannot be empty"),
        (ListingChanges(photos=()), "at least one photo"),
        (ListingChanges(photos=(PhotoPath(f"{BUYER}/a.jpg"),)), "photos that you uploaded"),
        (
            ListingChanges(
                photos=tuple(PhotoPath(f"{SELLER}/{n}.jpg") for n in range(MAX_PHOTOS + 1))
            ),
            "up to 12",
        ),
    ],
)
def test_changes_are_checked(changes: ListingChanges, message: str) -> None:
    with pytest.raises(InvalidError, match=message):
        changes.validated_for(SELLER)


@pytest.mark.parametrize("status", list(ListingStatus))
def test_only_a_live_listing_can_be_edited(status: ListingStatus) -> None:
    listing = a_listing(status=status)
    with pytest.raises(ForbiddenError):
        listing.ensure_can_be_edited_by(BUYER)
    if status is ListingStatus.LIVE:
        listing.ensure_can_be_edited_by(SELLER)
    else:
        with pytest.raises(ConflictError):
            listing.ensure_can_be_edited_by(SELLER)


def test_a_shelf_knows_where_its_next_page_starts() -> None:
    item = OwnListing(a_listing(), PrivateDetails())
    assert Shelf((item,), total=3, offset=1).next_offset == 2
    assert Shelf((item,), total=3, offset=2).next_offset is None
    assert Shelf((), total=3, offset=9).next_offset is None

import pytest

from garderobe.domain.age import AgeAnswer
from garderobe.domain.people import LocalProfile
from tests.builders import BUYER, GARMENT, LISTING, OTHER_BUYER, SELLER, a_garment, a_listing
from tests.memory import World


@pytest.fixture
def world() -> World:
    """A seller in Norwood with one live listing, together with two possible buyers."""
    return World(
        garments={GARMENT: a_garment()},
        profiles={
            SELLER: LocalProfile(SELLER, "norwood", AgeAnswer.CONFIRMED),
            BUYER: LocalProfile(BUYER, "Unley, SA", AgeAnswer.CONFIRMED),
            OTHER_BUYER: LocalProfile(OTHER_BUYER, None, AgeAnswer.CONFIRMED),
        },
        listings={LISTING: a_listing()},
    )

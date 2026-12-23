"""The seller's own profile, and what another person may see of someone."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from uuid import UUID

from garderobe.domain.age import AgeAnswer
from garderobe.domain.errors import InvalidError
from garderobe.domain.identity import IdentityMode
from garderobe.domain.suburbs import Suburb, SuburbDirectory


@dataclass(frozen=True, slots=True)
class LocalProfile:
    """The parts of a person's own profile that the marketplace needs."""

    user_id: UUID
    suburb: str | None = None
    age: AgeAnswer = AgeAnswer.UNANSWERED

    def home(self, directory: SuburbDirectory) -> Suburb | None:
        """Return the centre of the person's suburb, which is never their device location."""
        return directory.resolve(self.suburb)

    def selling_suburb(self, directory: SuburbDirectory) -> Suburb:
        home = self.home(directory)
        if home is None:
            raise InvalidError("Set your suburb in your account before listing locally.")
        return home


@dataclass(frozen=True, slots=True)
class IdentityBadge:
    """Says when somebody passed an ID check, and whether it was only a test."""

    mode: IdentityMode
    checked_on: date


@dataclass(frozen=True, slots=True)
class PublicSeller:
    """Everything that a stranger may know about a person."""

    user_id: UUID
    local_name: str | None
    suburb: str | None
    completed_handovers: int
    no_shows: int
    member_since: date | None
    id_check: IdentityBadge | None = None


@dataclass(frozen=True, slots=True)
class BlockedPerson:
    user_id: UUID
    local_name: str | None
    blocked_at: datetime

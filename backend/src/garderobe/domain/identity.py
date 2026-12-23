"""The optional ID check: what a finished session proves, and what Garderobe may keep of it."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime
from enum import StrEnum
from uuid import UUID

from garderobe.domain.age import BirthDate, TradingAgeRule, adelaide_date
from garderobe.domain.errors import AgeRestrictedError

CONSENT_VERSION = "2026-12-23.3"
"""The wording that people agree to now, which matches components/garderobe/identity/consent.ts."""


class IdentityMode(StrEnum):
    """Test checks use pretend documents, so they must never appear as real ones."""

    TEST = "test"
    LIVE = "live"


class CheckStatus(StrEnum):
    NONE = "none"
    PENDING = "pending"
    VERIFIED = "verified"
    FAILED = "failed"


class FailureReason(StrEnum):
    DECLINED = "declined"
    DOCUMENT_EXPIRED = "document_expired"
    DOCUMENT_UNREADABLE = "document_unreadable"
    DOCUMENT_UNSUPPORTED = "document_unsupported"
    SELFIE_MISMATCH = "selfie_mismatch"
    UNDER_18 = "under_18"
    OTHER = "other"


class SessionState(StrEnum):
    """Where a session stands with the provider, whichever provider that is."""

    OPEN = "open"
    PROCESSING = "processing"
    VERIFIED = "verified"
    FAILED = "failed"
    CLOSED = "closed"
    ERASED = "erased"


@dataclass(frozen=True, slots=True)
class IdentitySession:
    """One attempt, as the provider describes it.

    The birth date and the address of the capture page stay out of `repr`, so that neither can
    reach a log by accident.
    """

    reference: str
    mode: IdentityMode
    state: SessionState
    person_id: UUID | None
    selfie_required: bool = False
    failure: FailureReason | None = None
    born: BirthDate | None = field(default=None, repr=False)
    url: str | None = field(default=None, repr=False)

    @property
    def is_finished(self) -> bool:
        return self.state in {SessionState.VERIFIED, SessionState.FAILED}

    @property
    def awaits_age_result(self) -> bool:
        """Say whether a result that could show somebody to be under 18 is still to be stored."""
        return (
            self.state in {SessionState.PROCESSING, SessionState.VERIFIED}
            or self.failure is FailureReason.UNDER_18
        )


@dataclass(frozen=True, slots=True)
class IdentityDecision:
    """The outcome to store, which passed when there is no failure."""

    person_id: UUID
    reference: str
    mode: IdentityMode
    failure: FailureReason | None

    @property
    def status(self) -> CheckStatus:
        return CheckStatus.FAILED if self.failure else CheckStatus.VERIFIED


@dataclass(frozen=True, slots=True)
class IdentityCheck:
    """Decides pass or fail from a session that the provider has finished with."""

    age_rule: TradingAgeRule = field(default_factory=TradingAgeRule)

    def decide(self, session: IdentitySession, today: date) -> IdentityDecision | None:
        """Return nothing while there is no outcome, or when nobody can be matched to it."""
        if not session.is_finished or session.person_id is None:
            return None
        return IdentityDecision(
            session.person_id, session.reference, session.mode, self._failure(session, today)
        )

    def _failure(self, session: IdentitySession, today: date) -> FailureReason | None:
        if session.state is SessionState.FAILED:
            return session.failure or FailureReason.OTHER
        # An unknown birth date proves nothing about age, so it can never pass.
        if not session.selfie_required or session.born is None:
            return FailureReason.OTHER
        try:
            self.age_rule.ensure_old_enough(session.born, today)
        except AgeRestrictedError:
            return FailureReason.UNDER_18
        return None


@dataclass(frozen=True, slots=True)
class StoredCheck:
    """The row that Garderobe keeps for a person, which names no document or birth date."""

    reference: str
    mode: IdentityMode
    status: CheckStatus
    failure: FailureReason | None
    consent_version: str
    decided_at: datetime | None

    @property
    def checked_on(self) -> date | None:
        if self.status is not CheckStatus.VERIFIED or self.decided_at is None:
            return None
        return adelaide_date(self.decided_at)

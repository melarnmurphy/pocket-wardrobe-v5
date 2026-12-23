"""The optional ID check, from starting one to acting on what the provider reports."""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from datetime import date
from uuid import UUID

from garderobe.domain.age import adelaide_date
from garderobe.domain.errors import ConflictError, InvalidError, UnavailableError
from garderobe.domain.identity import (
    CONSENT_VERSION,
    CheckStatus,
    FailureReason,
    IdentityCheck,
    IdentityDecision,
    IdentityMode,
    IdentitySession,
    SessionState,
    StoredCheck,
)
from garderobe.repositories.protocols import IdentityCheckRepository, IdentityProvider
from garderobe.services.trading import Clock, TradingGate, utc_now

UNAVAILABLE = "ID checks are not available just now. You can still buy and sell without one."
CANNOT_REMOVE = "This result stays until a later ID check shows that you are 18 or over."
STILL_PROCESSING = "Your ID check is being processed. You can remove it once the result is in."
ATTEMPT_WINDOW_SECONDS = 300
MAX_REPLAYS = 5


@dataclass(frozen=True, slots=True)
class CheckSummary:
    """What a person sees about their own check."""

    available: bool
    status: CheckStatus = CheckStatus.NONE
    failure: FailureReason | None = None
    checked_on: date | None = None
    mode: IdentityMode | None = None


class IdentityCheckService:
    """Starts a check and reports on it, for one signed-in person."""

    def __init__(
        self,
        *,
        provider: IdentityProvider | None,
        checks: IdentityCheckRepository,
        gate: TradingGate,
        clock: Clock = utc_now,
    ) -> None:
        self._provider = provider
        self._checks = checks
        self._gate = gate
        self._clock = clock

    async def summary(self, user_id: UUID) -> CheckSummary:
        """Describe the check in the running mode, so that the other mode reads as none."""
        if self._provider is None:
            return CheckSummary(available=False)
        mode = self._provider.mode
        check = await self._checks.own(user_id)
        if check is None or check.mode is not mode:
            return CheckSummary(available=True, mode=mode)
        return CheckSummary(True, check.status, check.failure, check.checked_on, mode)

    async def start(self, user_id: UUID, consent_version: str) -> str:
        """Return the address of the capture page, which works once and is never stored."""
        provider = self._provider
        if provider is None:
            raise UnavailableError(UNAVAILABLE)
        if consent_version != CONSENT_VERSION:
            raise InvalidError("The ID check wording has changed. Reload the page to read it.")
        await self._gate.ensure_confirmed(user_id)

        check = await self._checks.own(user_id)
        if check and check.mode is provider.mode:
            if check.status is CheckStatus.VERIFIED:
                raise ConflictError("Your ID has already been checked.")
            if check.status is CheckStatus.PENDING:
                session = await self._pending_session(provider, user_id, check)
                if session and session.url and check.consent_version == consent_version:
                    return session.url

        session = await self._open_session(provider, user_id, consent_version, check)
        await self._checks.begin(session.reference, session.mode, consent_version)
        if not session.url:
            raise UnavailableError(UNAVAILABLE)
        return session.url

    async def remove(self, user_id: UUID) -> None:
        """Forget the check, and first erase what the provider holds for an unfinished one.

        A submitted check stays until its result is in, because removing it could hide that the
        person is under 18. A finished session is erased when its outcome is stored.
        """
        check = await self._checks.own(user_id)
        if check is None:
            return
        if await self._checks.found_under_18(user_id, check.mode):
            raise ConflictError(CANNOT_REMOVE)
        provider = self._provider
        if provider and check.mode is provider.mode and check.status is CheckStatus.PENDING:
            session = await provider.find(check.reference)
            if session and session.person_id == user_id:
                if session.awaits_age_result:
                    raise ConflictError(STILL_PROCESSING)
                if session.state is not SessionState.ERASED:
                    await provider.redact(session.reference)
        try:
            await self._checks.remove()
        except ConflictError:
            raise ConflictError(CANNOT_REMOVE) from None

    async def _open_session(
        self,
        provider: IdentityProvider,
        user_id: UUID,
        consent_version: str,
        check: StoredCheck | None,
    ) -> IdentitySession:
        """Create a session, passing over any that an earlier attempt has already used.

        The provider replays its first answer for a repeated key, so a check that was removed a
        moment ago would otherwise come back closed. Reading the session shows how it stands now.
        """
        previous = check.reference if check else ""
        for _ in range(MAX_REPLAYS):
            key = self._idempotency_key(user_id, provider.mode, consent_version, previous)
            created = await provider.create(user_id, idempotency_key=key)
            session = await provider.find(created.reference)
            if session and session.state is SessionState.OPEN:
                return session
            previous = created.reference
        raise UnavailableError(UNAVAILABLE)

    @staticmethod
    async def _pending_session(
        provider: IdentityProvider, user_id: UUID, check: StoredCheck
    ) -> IdentitySession | None:
        """Return the open session, or nothing when the person needs a new one."""
        session = await provider.find(check.reference)
        # The stored reference came from the person, so it may name somebody else's session.
        if session is None or session.person_id != user_id:
            return None
        if session.state in {SessionState.PROCESSING, SessionState.VERIFIED}:
            raise ConflictError("Your ID check is still being processed. Please look back soon.")
        return session if session.state is SessionState.OPEN else None

    def _idempotency_key(
        self, user_id: UUID, mode: IdentityMode, consent_version: str, previous: str
    ) -> str:
        """Give a double click one session, and a real retry another.

        The provider replays its first answer for a key, even an error. The window lets a person
        try again soon after one.
        """
        window = int(self._clock().timestamp()) // ATTEMPT_WINDOW_SECONDS
        parts = (str(user_id), mode.value, consent_version, previous, str(window))
        return hashlib.sha256("|".join(parts).encode()).hexdigest()


class IdentityEventService:
    """Acts on signed messages from the provider, which arrive without a signed-in person."""

    def __init__(self, *, provider: IdentityProvider | None, clock: Clock = utc_now) -> None:
        self._provider = provider
        self._clock = clock
        self._rule = IdentityCheck()

    async def decide(self, payload: bytes, signature: str) -> IdentityDecision | None:
        """Return the outcome to store, or nothing when the message needs no action."""
        provider = self._available()
        reference = provider.read_event(payload, signature)
        session = await provider.result(reference) if reference else None
        if session is None or session.mode is not provider.mode:
            return None
        return self._rule.decide(session, adelaide_date(self._clock()))

    async def redact(self, payload: bytes, signature: str) -> None:
        """Erase the provider's copy, which the caller asks for once the outcome is stored."""
        provider = self._available()
        reference = provider.read_event(payload, signature)
        session = await provider.find(reference) if reference else None
        if session is None or session.mode is not provider.mode:
            return
        if session.is_finished and session.person_id is not None:
            await provider.redact(session.reference)

    def _available(self) -> IdentityProvider:
        if self._provider is None:
            raise UnavailableError(UNAVAILABLE)
        return self._provider

"""Stripe Identity, which is the only place that knows Stripe's own names."""

from __future__ import annotations

import logging
from collections.abc import Awaitable
from datetime import date
from typing import Final
from uuid import UUID

import stripe
from stripe.identity import VerificationSession

from garderobe.domain.age import BirthDate
from garderobe.domain.errors import UnauthenticatedError, UnavailableError
from garderobe.domain.identity import FailureReason, IdentityMode, IdentitySession, SessionState

logger = logging.getLogger(__name__)

API_VERSION: Final = "2026-12-16.endive"
TIMEOUT_SECONDS: Final = 6.0

FINISHED_EVENTS: Final = frozenset(
    {
        "identity.verification_session.verified",
        "identity.verification_session.requires_input",
    }
)

_REASONS: Final = {
    "consent_declined": FailureReason.DECLINED,
    "country_not_supported": FailureReason.DOCUMENT_UNSUPPORTED,
    "document_expired": FailureReason.DOCUMENT_EXPIRED,
    "document_type_not_supported": FailureReason.DOCUMENT_UNSUPPORTED,
    "document_unverified_other": FailureReason.DOCUMENT_UNREADABLE,
    "selfie_document_missing_photo": FailureReason.DOCUMENT_UNSUPPORTED,
    "selfie_face_mismatch": FailureReason.SELFIE_MISMATCH,
    "selfie_manipulated": FailureReason.SELFIE_MISMATCH,
    "selfie_unverified_other": FailureReason.SELFIE_MISMATCH,
    "under_supported_age": FailureReason.UNDER_18,
}


class StripeIdentityProvider:
    """Creates, reads and erases verification sessions with a restricted key.

    Stripe's exceptions can quote a message body, a key or an address. Each one is replaced with
    a plain refusal, and the log receives its type alone.
    """

    def __init__(
        self,
        *,
        api_key: str,
        webhook_secret: str,
        return_url: str,
        mode: IdentityMode,
        http_client: stripe.HTTPClient | None = None,
    ) -> None:
        self.mode = mode
        self._webhook_secret = webhook_secret
        self._return_url = return_url
        self._http = http_client or stripe.HTTPXClient(timeout=TIMEOUT_SECONDS)
        self._client = stripe.StripeClient(
            api_key,
            stripe_version=API_VERSION,
            max_network_retries=1,
            http_client=self._http,
        )
        self._sessions = self._client.v1.identity.verification_sessions

    async def create(self, person_id: UUID, *, idempotency_key: str) -> IdentitySession:
        """Open a session that tells Stripe nothing about the person except their account ID."""
        session = await self._answer(
            self._sessions.create_async(
                {
                    "type": "document",
                    "client_reference_id": str(person_id),
                    "return_url": self._return_url,
                    "options": {
                        "document": {
                            "allowed_types": ["driving_license", "passport", "id_card"],
                            "require_live_capture": True,
                            "require_matching_selfie": True,
                        }
                    },
                },
                {"idempotency_key": idempotency_key},
            )
        )
        return self._describe(session)

    async def find(self, reference: str) -> IdentitySession | None:
        """Read a session without its birth date, or return nothing when Stripe has none."""
        try:
            session = await self._sessions.retrieve_async(reference)
        except stripe.InvalidRequestError as error:
            if error.code == "resource_missing":
                return None
            raise self._unavailable(error) from None
        except stripe.StripeError as error:
            raise self._unavailable(error) from None
        return self._describe(session)

    async def result(self, reference: str) -> IdentitySession:
        """Read a session with its birth date, which Stripe sends only when it is asked."""
        return self._describe(
            await self._answer(
                self._sessions.retrieve_async(reference, {"expand": ["verified_outputs.dob"]})
            )
        )

    async def redact(self, reference: str) -> None:
        await self._answer(self._sessions.redact_async(reference))

    def read_event(self, payload: bytes, signature: str) -> str | None:
        """Verify the signature and return the session's reference when the event matters."""
        try:
            event = self._client.construct_event(payload, signature, self._webhook_secret)
        except (stripe.SignatureVerificationError, ValueError):
            raise UnauthenticatedError("That message could not be verified.") from None
        if event.type not in FINISHED_EVENTS or self._mode_of(event.livemode) is not self.mode:
            return None
        reference = getattr(event.data.object, "id", None)
        return reference if isinstance(reference, str) else None

    async def close(self) -> None:
        await self._http.close_async()  # type: ignore[no-untyped-call]

    async def _answer(self, request: Awaitable[VerificationSession]) -> VerificationSession:
        try:
            return await request
        except stripe.StripeError as error:
            raise self._unavailable(error) from None

    @staticmethod
    def _unavailable(error: stripe.StripeError) -> UnavailableError:
        logger.error("Stripe Identity refused: %s", type(error).__name__)
        return UnavailableError()

    @classmethod
    def _describe(cls, session: VerificationSession) -> IdentitySession:
        error = session.last_error
        document = session.options.document if session.options else None
        return IdentitySession(
            reference=session.id,
            mode=cls._mode_of(session.livemode),
            state=cls._state_of(session),
            person_id=cls._person_of(session.client_reference_id),
            selfie_required=bool(getattr(document, "require_matching_selfie", False)),
            failure=_REASONS.get(error.code or "", FailureReason.OTHER) if error else None,
            born=cls._born(session),
            url=session.url,
        )

    @staticmethod
    def _state_of(session: VerificationSession) -> SessionState:
        # "validated" means that Stripe would allow an erasure, not that one has begun.
        if session.redaction and session.redaction.status != "validated":
            return SessionState.ERASED
        match session.status:
            case "verified":
                return SessionState.VERIFIED
            case "requires_input":
                # A new session has this status too, and only an error tells the two apart.
                return SessionState.FAILED if session.last_error else SessionState.OPEN
            case "canceled":
                return SessionState.CLOSED
            case _:
                return SessionState.PROCESSING

    @staticmethod
    def _mode_of(livemode: bool) -> IdentityMode:
        return IdentityMode.LIVE if livemode else IdentityMode.TEST

    @staticmethod
    def _person_of(raw: str | None) -> UUID | None:
        try:
            return UUID(raw) if raw else None
        except ValueError:
            return None

    @staticmethod
    def _born(session: VerificationSession) -> BirthDate | None:
        # Stripe leaves the birth date out of the object entirely unless it was asked for.
        dob = getattr(getattr(session, "verified_outputs", None), "dob", None)
        try:
            return BirthDate(date(dob.year, dob.month, dob.day)) if dob else None
        except (AttributeError, TypeError, ValueError):
            return None

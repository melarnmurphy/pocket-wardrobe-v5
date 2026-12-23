"""Offers, which either person can make and only the other person can answer."""

from __future__ import annotations

from dataclasses import dataclass, replace
from enum import StrEnum
from uuid import UUID

from garderobe.domain.errors import ConflictError, ForbiddenError
from garderobe.domain.money import Money


class OfferState(StrEnum):
    PENDING = "pending"
    ACCEPTED = "accepted"
    DECLINED = "declined"
    WITHDRAWN = "withdrawn"


class OfferResponse(StrEnum):
    ACCEPT = "accept"
    DECLINE = "decline"

    @property
    def resulting_state(self) -> OfferState:
        return OfferState.ACCEPTED if self is OfferResponse.ACCEPT else OfferState.DECLINED


@dataclass(frozen=True, slots=True)
class Offer:
    message_id: UUID
    thread_id: UUID
    sender_id: UUID
    amount: Money
    state: OfferState = OfferState.PENDING

    def respond(self, user_id: UUID, response: OfferResponse) -> Offer:
        if user_id == self.sender_id:
            raise ForbiddenError(f"You cannot {response} your own offer.")
        self._ensure_pending()
        return replace(self, state=response.resulting_state)

    def withdraw(self, user_id: UUID) -> Offer:
        if user_id != self.sender_id:
            raise ForbiddenError("You can only withdraw your own offer.")
        self._ensure_pending()
        return replace(self, state=OfferState.WITHDRAWN)

    def _ensure_pending(self) -> None:
        if self.state is not OfferState.PENDING:
            raise ConflictError(f"This offer has already been {self.state}.")

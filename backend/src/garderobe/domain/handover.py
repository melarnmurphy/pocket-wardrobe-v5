"""Handovers, which are a meeting in a public place that both people confirm afterwards."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, replace
from datetime import datetime
from enum import StrEnum
from typing import ClassVar
from uuid import UUID

from garderobe.domain.errors import ConflictError, ForbiddenError, InvalidError, NotFoundError
from garderobe.domain.money import Money
from garderobe.domain.text import optional_text, required_text


class HandoverState(StrEnum):
    PROPOSED = "proposed"
    AGREED = "agreed"
    COMPLETED = "completed"
    MISSED = "missed"
    CANCELLED = "cancelled"

    @property
    def is_finished(self) -> bool:
        return self in {HandoverState.COMPLETED, HandoverState.MISSED, HandoverState.CANCELLED}


class HandoverAction(StrEnum):
    AGREE = "agree"
    DECLINE = "decline"
    CANCEL = "cancel"
    REPORT_NO_SHOW = "no-show"
    CONFIRM = "confirm"


class PaymentMethod(StrEnum):
    """A label for what the two people did. Garderobe never handles the payment."""

    CASH = "cash"
    PAYID = "payid"
    BANK_TRANSFER = "bank transfer"


@dataclass(frozen=True, slots=True)
class HandoverPlan:
    """A proposed meeting that has passed validation."""

    place_name: str
    place_suburb: str
    place_note: str | None
    at: datetime

    @classmethod
    def compose(
        cls,
        *,
        place_name: str,
        place_suburb: str,
        place_note: str | None,
        at: datetime,
        now: datetime,
    ) -> HandoverPlan:
        if at.tzinfo is None:
            raise InvalidError("The handover time needs a time zone.")
        if at <= now:
            raise InvalidError("Choose a handover time in the future.")
        return cls(
            place_name=required_text(place_name, label="The meeting place", maximum=160),
            place_suburb=required_text(place_suburb, label="The suburb", maximum=120),
            place_note=optional_text(place_note, label="The note", maximum=500),
            at=at,
        )


@dataclass(frozen=True, slots=True)
class Handover:
    """The state machine. Each action returns a new handover or refuses with a reason."""

    id: UUID
    thread_id: UUID
    buyer_id: UUID
    seller_id: UUID
    proposed_by: UUID
    place_name: str
    place_suburb: str
    place_note: str | None
    at: datetime
    state: HandoverState = HandoverState.PROPOSED
    buyer_confirmed: bool = False
    seller_confirmed: bool = False
    payment_method: PaymentMethod | None = None
    paid: Money | None = None
    completed_at: datetime | None = None
    no_show_by: UUID | None = None

    _ALLOWED_FROM: ClassVar[dict[HandoverAction, frozenset[HandoverState]]] = {
        HandoverAction.AGREE: frozenset({HandoverState.PROPOSED}),
        HandoverAction.DECLINE: frozenset({HandoverState.PROPOSED}),
        HandoverAction.CANCEL: frozenset({HandoverState.PROPOSED, HandoverState.AGREED}),
        HandoverAction.REPORT_NO_SHOW: frozenset({HandoverState.AGREED}),
        HandoverAction.CONFIRM: frozenset({HandoverState.AGREED}),
    }

    def agree(self, user_id: UUID, now: datetime) -> Handover:
        self._ensure_answerable_by(user_id, HandoverAction.AGREE)
        if self.at <= now:
            raise ConflictError("That time has passed. Decline it and propose a new one.")
        return replace(self, state=HandoverState.AGREED)

    def decline(self, user_id: UUID) -> Handover:
        self._ensure_answerable_by(user_id, HandoverAction.DECLINE)
        return replace(self, state=HandoverState.CANCELLED)

    def cancel(self, user_id: UUID) -> Handover:
        self._ensure_participant(user_id)
        self._ensure_allowed(HandoverAction.CANCEL)
        return replace(self, state=HandoverState.CANCELLED)

    def report_no_show(self, user_id: UUID, now: datetime) -> Handover:
        """Record the other person as the one who did not come."""
        self._ensure_participant(user_id)
        self._ensure_allowed(HandoverAction.REPORT_NO_SHOW)
        if now < self.at:
            raise ConflictError("You can report a no-show once the agreed time has passed.")
        if self.buyer_confirmed or self.seller_confirmed:
            raise ConflictError("One of you has already confirmed that this handover took place.")
        other = self.seller_id if user_id == self.buyer_id else self.buyer_id
        return replace(self, state=HandoverState.MISSED, no_show_by=other)

    def confirm(
        self, user_id: UUID, now: datetime, method: PaymentMethod | None, paid: Money | None
    ) -> Handover:
        """Record one person's confirmation, where the second one completes the sale.

        Confirming twice changes nothing, so a repeated tap is harmless.
        """
        self._ensure_participant(user_id)
        if self.state is HandoverState.COMPLETED:
            return self
        self._ensure_allowed(HandoverAction.CONFIRM)
        if self.has_confirmed(user_id):
            return self
        confirmed = replace(
            self,
            buyer_confirmed=self.buyer_confirmed or user_id == self.buyer_id,
            seller_confirmed=self.seller_confirmed or user_id == self.seller_id,
            payment_method=self.payment_method or method,
            paid=self._agreed_amount(paid),
        )
        if not (confirmed.buyer_confirmed and confirmed.seller_confirmed):
            return confirmed
        return replace(confirmed, state=HandoverState.COMPLETED, completed_at=now)

    def _agreed_amount(self, paid: Money | None) -> Money | None:
        """Trust neither amount when the two people state different ones."""
        if self.paid is not None and paid is not None and self.paid != paid:
            return None
        return self.paid if self.paid is not None else paid

    def has_confirmed(self, user_id: UUID) -> bool:
        return self.buyer_confirmed if user_id == self.buyer_id else self.seller_confirmed

    def ensure_can_be_replaced(self) -> None:
        """Allow a new proposal only after this one has finished."""
        if not self.state.is_finished:
            raise ConflictError("Cancel the current handover before you propose another one.")

    def ensure_can_be_rescheduled_by(self, user_id: UUID, suggestion: Handover | None) -> None:
        """Allow a different time to be suggested for this plan.

        An unanswered proposal is replaced. An agreed plan stands beside one suggestion.
        """
        self._ensure_participant(user_id)
        if self.state is HandoverState.PROPOSED:
            return
        self._ensure_unfinished()
        if self.buyer_confirmed or self.seller_confirmed:
            raise ConflictError("One of you has already confirmed that this handover took place.")
        if suggestion:
            raise ConflictError("Another time has already been suggested. Answer that one first.")

    def _ensure_answerable_by(self, user_id: UUID, action: HandoverAction) -> None:
        self._ensure_participant(user_id)
        if user_id == self.proposed_by:
            raise ForbiddenError("The other person needs to answer the handover you proposed.")
        self._ensure_allowed(action)

    def _ensure_participant(self, user_id: UUID) -> None:
        if user_id not in {self.buyer_id, self.seller_id}:
            raise NotFoundError("That handover could not be found.")

    def _ensure_allowed(self, action: HandoverAction) -> None:
        if self.state in self._ALLOWED_FROM[action]:
            return
        if self.state is HandoverState.PROPOSED:
            raise ConflictError("Both people need to agree to the handover first.")
        if self.state is HandoverState.AGREED:
            raise ConflictError("This handover has already been agreed.")
        self._ensure_unfinished()

    def _ensure_unfinished(self) -> None:
        if not self.state.is_finished:
            return
        reason = "marked as missed" if self.state is HandoverState.MISSED else self.state
        raise ConflictError(f"This handover has already been {reason}.")


@dataclass(frozen=True, slots=True)
class HandoverPlans:
    """Where the meeting stands, with any change to it that is waiting for an answer."""

    current: Handover | None = None
    """The agreed plan when there is one, and otherwise the newest handover."""
    suggestion: Handover | None = None
    """A different time suggested for the agreed plan."""

    @classmethod
    def of(cls, newest_first: Sequence[Handover]) -> HandoverPlans:
        by_state = {it.state: it for it in reversed(newest_first)}
        agreed = by_state.get(HandoverState.AGREED)
        if agreed is None:
            return cls(newest_first[0] if newest_first else None)
        return cls(agreed, by_state.get(HandoverState.PROPOSED))

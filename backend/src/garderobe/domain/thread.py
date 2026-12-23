"""One-to-one conversations between a buyer and a seller about one listing."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from uuid import UUID

from garderobe.domain.errors import ConflictError, DomainError, NotFoundError
from garderobe.domain.handover import Handover, HandoverState
from garderobe.domain.listing import ListingStatus, PrivateDetails
from garderobe.domain.money import Money
from garderobe.domain.offer import OfferState
from garderobe.domain.photos import PhotoPath
from garderobe.domain.text import optional_text, required_text

MAX_MESSAGE_LENGTH = 2000


class Role(StrEnum):
    BUYER = "buyer"
    SELLER = "seller"

    @property
    def other(self) -> Role:
        return Role.SELLER if self is Role.BUYER else Role.BUYER


class ThreadState(StrEnum):
    OPEN = "open"
    HANDOVER_ARRANGED = "handover arranged"
    COMPLETED = "completed"
    DECLINED = "declined"
    EXPIRED = "expired"
    BLOCKED = "blocked"

    @property
    def is_closed(self) -> bool:
        """A closed conversation takes no more offers or handovers."""
        return self not in {ThreadState.OPEN, ThreadState.HANDOVER_ARRANGED}

    @property
    def takes_messages(self) -> bool:
        """A finished sale still takes messages, in case something needs sorting out."""
        return not self.is_closed or self is ThreadState.COMPLETED


_CLOSED_REASONS = {
    ThreadState.COMPLETED: "This sale is already complete.",
    ThreadState.DECLINED: "This listing has closed, so the conversation has closed too.",
    ThreadState.EXPIRED: "This conversation has expired.",
    ThreadState.BLOCKED: "This conversation is closed.",
}


@dataclass(frozen=True, slots=True)
class SalePrices:
    agreed: Money | None = None
    final: Money | None = None


@dataclass(frozen=True, slots=True)
class Thread:
    id: UUID
    listing_id: UUID
    buyer_id: UUID
    seller_id: UUID
    state: ThreadState
    last_message_at: datetime
    created_at: datetime
    holds_piece: bool = False
    """True while the listing is reserved for this conversation, and after it sells here."""

    def role_of(self, user_id: UUID) -> Role:
        """Refuse an outsider as though the conversation did not exist."""
        if user_id == self.buyer_id:
            return Role.BUYER
        if user_id == self.seller_id:
            return Role.SELLER
        raise NotFoundError("That conversation could not be found.")

    def counterpart_of(self, user_id: UUID) -> UUID:
        return self.seller_id if self.role_of(user_id) is Role.BUYER else self.buyer_id

    def ensure_can_receive_message_from(self, user_id: UUID) -> None:
        self.role_of(user_id)
        if not self.state.takes_messages:
            raise ConflictError(_CLOSED_REASONS[self.state])

    def ensure_open_for(self, user_id: UUID) -> None:
        """Check that this person can still make an offer or arrange a handover."""
        self.role_of(user_id)
        if self.state.is_closed:
            raise ConflictError(_CLOSED_REASONS[self.state])

    def ensure_can_be_released_by(self, user_id: UUID, handover: Handover | None) -> None:
        """Let either person end a reservation, unless a meeting has been agreed.

        An agreed meeting has its own ways to end, which are cancelling and a no-show.
        """
        self.ensure_open_for(user_id)
        if not self.holds_piece:
            raise ConflictError("This piece is not being held for this conversation.")
        if handover and handover.state is HandoverState.AGREED:
            raise ConflictError("Cancel the handover before you release this piece.")

    def can_be_released_by(self, user_id: UUID, handover: Handover | None) -> bool:
        try:
            self.ensure_can_be_released_by(user_id, handover)
        except DomainError:
            return False
        return True

    def prices_from(self, details: PrivateDetails | None) -> SalePrices:
        """Show prices only in the conversation that made the sale.

        The seller may know the agreed price everywhere, but it would be misleading beside a
        different buyer. A sale from before reservations existed has only its state.
        """
        if details is None or not (self.holds_piece or self.state is ThreadState.COMPLETED):
            return SalePrices()
        return SalePrices(details.agreed_price, details.sold_for)


class MessageKind(StrEnum):
    TEXT = "text"
    OFFER = "offer"
    HANDOVER_PROPOSAL = "handover proposal"
    SYSTEM = "system"


@dataclass(frozen=True, slots=True)
class Note:
    """What a person writes, where only an offer can go without words."""

    text: str
    offer: Money | None = None

    @classmethod
    def compose(cls, text: str | None, offer: Money | None = None) -> Note:
        if offer is None:
            return cls(required_text(text or "", label="The message", maximum=MAX_MESSAGE_LENGTH))
        words = optional_text(text, label="The message", maximum=MAX_MESSAGE_LENGTH)
        return cls(words or "", offer)

    @property
    def kind(self) -> MessageKind:
        return MessageKind.TEXT if self.offer is None else MessageKind.OFFER


@dataclass(frozen=True, slots=True)
class Message:
    id: UUID
    thread_id: UUID
    sender_id: UUID
    kind: MessageKind
    body: str
    offer_amount: Money | None
    offer_state: OfferState | None
    sent_at: datetime
    read_at: datetime | None


@dataclass(frozen=True, slots=True)
class ThreadSummary:
    """One row of a person's inbox."""

    id: UUID
    listing_id: UUID
    listing_title: str | None
    listing_photo: PhotoPath | None
    listing_status: ListingStatus
    ask: Money
    state: ThreadState
    counterpart_id: UUID
    counterpart_name: str | None
    my_role: Role
    last_message_body: str | None
    last_message_at: datetime | None
    unread_count: int

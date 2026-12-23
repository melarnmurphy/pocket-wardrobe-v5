"""In-memory repositories that refuse in the same bare way that Postgres does.

Each change applies the domain rule and hides its message, so a test that sees a specific
message proves that the service explained the refusal.
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Callable, Iterable, Iterator, Mapping, Sequence
from contextlib import contextmanager
from dataclasses import dataclass, field, replace
from datetime import datetime, timedelta
from uuid import UUID, uuid4

from garderobe.api.container import Services
from garderobe.domain.age import BirthDate
from garderobe.domain.errors import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    UnauthenticatedError,
)
from garderobe.domain.garment import Garment
from garderobe.domain.handover import (
    Handover,
    HandoverPlan,
    HandoverPlans,
    HandoverState,
    PaymentMethod,
)
from garderobe.domain.identity import (
    CheckStatus,
    FailureReason,
    IdentityMode,
    IdentitySession,
    SessionState,
    StoredCheck,
)
from garderobe.domain.listing import (
    Listing,
    ListingChanges,
    ListingStatus,
    NewListing,
    OwnListing,
    PrivateDetails,
    Shelf,
)
from garderobe.domain.money import Money
from garderobe.domain.nearby import NearbyListing, NearbyMatches, NearbySearch
from garderobe.domain.offer import Offer, OfferResponse, OfferState
from garderobe.domain.people import BlockedPerson, IdentityBadge, LocalProfile, PublicSeller
from garderobe.domain.photos import PhotoPath
from garderobe.domain.pricing import Comparable, PriceEstimator
from garderobe.domain.suburbs import Suburb, SuburbDirectory
from garderobe.domain.thread import Message, Note, Thread, ThreadState, ThreadSummary
from garderobe.repositories.protocols import IdentityProvider
from garderobe.services.conversations import ConversationService
from garderobe.services.handovers import HandoverService
from garderobe.services.identity import IdentityCheckService
from garderobe.services.listings import ListingService
from garderobe.services.nearby import NearbyService
from garderobe.services.pricing import PricingService
from garderobe.services.profiles import ProfileService
from garderobe.services.safety import SafetyService
from garderobe.services.trading import RecentConfirmations, TradingGate
from tests.builders import NOW

BARE = "bare refusal"


@contextmanager
def bare() -> Iterator[None]:
    try:
        yield
    except (NotFoundError, ForbiddenError, ConflictError) as error:
        raise type(error)(BARE) from error


@dataclass
class World:
    """The state that every person shares."""

    garments: dict[UUID, Garment] = field(default_factory=dict)
    profiles: dict[UUID, LocalProfile] = field(default_factory=dict)
    listings: dict[UUID, Listing] = field(default_factory=dict)
    threads: dict[UUID, Thread] = field(default_factory=dict)
    offers: dict[UUID, Offer] = field(default_factory=dict)
    messages: list[Message] = field(default_factory=list)
    sent_keys: dict[tuple[UUID, UUID], Message] = field(default_factory=dict)
    handovers: dict[UUID, Handover] = field(default_factory=dict)
    comparables: list[Comparable] = field(default_factory=list)
    blocks: list[tuple[UUID, UUID]] = field(default_factory=list)
    reports: list[tuple[UUID, UUID, str]] = field(default_factory=list)
    agreed: dict[UUID, Money] = field(default_factory=dict)
    sold: dict[UUID, Money] = field(default_factory=dict)
    removed: set[UUID] = field(default_factory=set)
    listed: list[UUID] = field(default_factory=list)
    born: dict[UUID, BirthDate] = field(default_factory=dict)
    confirmations: RecentConfirmations = field(default_factory=RecentConfirmations)
    checks: dict[UUID, StoredCheck] = field(default_factory=dict)
    provider: IdentityProvider | None = None
    found_under_18: set[tuple[UUID, IdentityMode]] = field(default_factory=set)
    badges: dict[UUID, IdentityBadge] = field(default_factory=dict)
    profile_reads: int = 0
    views: int = 0
    now: datetime = NOW

    def as_user(self, user_id: UUID) -> Services:
        memory = MemoryRepositories(self, user_id)
        suburbs = SuburbDirectory.adelaide()
        listings, threads = MemoryListings(memory), MemoryThreads(memory)
        handovers, photos = MemoryHandovers(memory), MemoryPhotos()
        checks = MemoryIdentityChecks(memory)
        gate = TradingGate(
            profiles=memory,
            checks=checks,
            identity_mode=self.provider.mode if self.provider else None,
            confirmations=self.confirmations,
            born=self.born.get(user_id),
            clock=lambda: self.now,
        )
        return Services(
            listings=ListingService(
                listings=listings,
                garments=memory,
                profiles=memory,
                threads=threads,
                photos=photos,
                suburbs=suburbs,
                gate=gate,
            ),
            nearby=NearbyService(
                listings=listings, profiles=memory, photos=photos, suburbs=suburbs
            ),
            conversations=ConversationService(
                threads=threads,
                handovers=handovers,
                listings=listings,
                profiles=memory,
                photos=photos,
                gate=gate,
            ),
            handovers=HandoverService(
                handovers=handovers,
                threads=threads,
                listings=listings,
                gate=gate,
                clock=lambda: self.now,
            ),
            pricing=PricingService(garments=memory, comparables=memory, estimator=PriceEstimator()),
            safety=SafetyService(blocks=MemoryBlocks(memory), listings=listings),
            identity=IdentityCheckService(
                provider=self.provider,
                checks=checks,
                gate=gate,
                clock=lambda: self.now,
            ),
            profiles=ProfileService(profiles=memory, suburbs=suburbs),
        )

    def plans_for(self, thread_id: UUID) -> HandoverPlans:
        found = [item for item in self.handovers.values() if item.thread_id == thread_id]
        return HandoverPlans.of(found[::-1])

    def end_plans(self, thread_id: UUID, state: HandoverState) -> None:
        for item in list(self.handovers.values()):
            if item.thread_id == thread_id and item.state is state:
                self.handovers[item.id] = replace(item, state=HandoverState.CANCELLED)

    def pass_time(self, **duration: int) -> None:
        self.now += timedelta(**duration)


class MemoryRepositories:
    """Garments, profiles and comparables."""

    def __init__(self, world: World, user_id: UUID) -> None:
        self.world = world
        self.user_id = user_id

    async def find_owned(self, garment_id: UUID, owner_id: UUID) -> Garment | None:
        garment = self.world.garments.get(garment_id)
        return garment if garment and garment.owner_id == owner_id == self.user_id else None

    async def mark_listed(self, garment_id: UUID, owner_id: UUID) -> None:
        self.world.listed.append(garment_id)

    async def own(self, user_id: UUID) -> LocalProfile:
        self.world.profile_reads += 1
        return self.world.profiles.get(user_id, LocalProfile(user_id))

    async def settle_in(self, user_id: UUID, suburb: Suburb) -> None:
        profile = self.world.profiles.get(user_id, LocalProfile(user_id))
        self.world.profiles[user_id] = replace(profile, suburb=suburb.key)

    async def public_seller(self, user_id: UUID) -> PublicSeller | None:
        profile = self.world.profiles.get(user_id)
        if profile is None:
            return None
        badge = self.world.badges.get(user_id)
        return PublicSeller(user_id, "Alex", profile.suburb, 2, 0, NOW.date(), badge)

    async def similar_to(self, garment: Garment) -> Sequence[Comparable]:
        return self.world.comparables


class MemoryIdentityChecks:
    def __init__(self, memory: MemoryRepositories) -> None:
        self._checks, self._user_id = memory.world.checks, memory.user_id
        self._findings = memory.world.found_under_18

    async def own(self, user_id: UUID) -> StoredCheck | None:
        return self._checks.get(user_id) if user_id == self._user_id else None

    async def begin(self, reference: str, mode: IdentityMode, consent_version: str) -> None:
        self._checks[self._user_id] = StoredCheck(
            reference, mode, CheckStatus.PENDING, None, consent_version, None
        )

    async def remove(self) -> None:
        check = self._checks.get(self._user_id)
        if check and (self._user_id, check.mode) in self._findings:
            raise ConflictError(BARE)
        self._checks.pop(self._user_id, None)

    async def found_under_18(self, user_id: UUID, mode: IdentityMode) -> bool:
        return (user_id, mode) in self._findings


class FakeIdentityProvider:
    """A second provider, which shows that the rule and the services do not know Stripe."""

    def __init__(self, mode: IdentityMode = IdentityMode.TEST) -> None:
        self.mode = mode
        self.sessions: dict[str, IdentitySession] = {}
        self.keys: dict[str, str] = {}
        self.redacted: list[str] = []
        self.closed = False
        self._addresses = 0

    async def create(self, person_id: UUID, *, idempotency_key: str) -> IdentitySession:
        reference = self.keys.setdefault(idempotency_key, f"vs_{uuid4().hex}")
        opened = IdentitySession(reference, self.mode, SessionState.OPEN, person_id, True)
        self.sessions.setdefault(reference, opened)
        return self._with_address(reference)

    async def find(self, reference: str) -> IdentitySession | None:
        if reference not in self.sessions:
            return None
        return replace(self._with_address(reference), born=None)

    async def result(self, reference: str) -> IdentitySession | None:
        return self.sessions.get(reference)

    async def redact(self, reference: str) -> None:
        self.redacted.append(reference)
        self.finish(reference, SessionState.ERASED)

    def read_event(self, payload: bytes, signature: str) -> str | None:
        """Accept any message signed "good", where the payload is the reference."""
        if signature != "good":
            raise UnauthenticatedError("That message could not be verified.")
        return payload.decode() or None

    async def close(self) -> None:
        self.closed = True

    def finish(
        self,
        reference: str,
        state: SessionState,
        *,
        born: BirthDate | None = None,
        failure: FailureReason | None = None,
    ) -> None:
        session = self.sessions[reference]
        self.sessions[reference] = replace(session, state=state, born=born, failure=failure)

    def _with_address(self, reference: str) -> IdentitySession:
        """Use a new address each time, because each one works once."""
        self._addresses += 1
        url = f"https://provider.test/{self._addresses}"
        return replace(self.sessions[reference], url=url)


class MemoryListings:
    def __init__(self, memory: MemoryRepositories) -> None:
        self._world, self._user_id = memory.world, memory.user_id

    async def find(self, listing_id: UUID) -> Listing | None:
        listing = self._world.listings.get(listing_id)
        return replace(listing, wear_count_at_listing=None) if listing else None

    async def private_details(self, listing_id: UUID) -> PrivateDetails | None:
        listing = self._world.listings.get(listing_id)
        if listing is None:
            return None
        is_seller = listing.is_sold_by(self._user_id)
        thread = self._world.threads.get(listing.reserved_for_thread_id or uuid4())
        may_know_prices = is_seller or (thread is not None and thread.buyer_id == self._user_id)
        return PrivateDetails(
            agreed_price=self._world.agreed.get(listing_id) if may_know_prices else None,
            sold_for=self._world.sold.get(listing_id) if may_know_prices else None,
            wear_count=listing.visible_wear_count(self._user_id),
            removed_after_report=is_seller and listing_id in self._world.removed,
        )

    async def nearby(self, centre: Suburb, search: NearbySearch) -> NearbyMatches:
        live = [it for it in self._world.listings.values() if it.status is ListingStatus.LIVE]
        wanted = Suburb.normalise(search.suburb or "")
        chosen = [it for it in live if not wanted or Suburb.normalise(it.suburb) == wanted]
        page = chosen[search.offset : search.offset + search.limit]
        return NearbyMatches(
            listings=tuple(NearbyListing(listing, 1.5) for listing in page),
            total=len(chosen),
            by_suburb=Counter(Suburb.normalise(listing.suburb) for listing in live),
        )

    async def create(self, listing: NewListing, seller_id: UUID) -> UUID:
        listing_id = uuid4()
        request, garment = listing.request, listing.garment
        self._world.listings[listing_id] = Listing(
            id=listing_id,
            piece_id=garment.id,
            seller_id=seller_id,
            status=ListingStatus.LIVE,
            ask=request.ask,
            negotiable=request.negotiable,
            title=garment.display_title,
            brand=garment.brand,
            condition=request.condition,
            description=listing.description,
            category=garment.category,
            subcategory=garment.subcategory,
            size=listing.size,
            suburb=listing.suburb.name,
            photos=listing.photos,
            show_wear_count=request.show_wear_count,
            wear_count_at_listing=garment.wear_count,
            listed_at=self._world.now,
            created_at=self._world.now,
        )
        return listing_id

    async def edit(self, listing_id: UUID, changes: ListingChanges) -> None:
        with bare():
            listing = self._world.listings.get(listing_id)
            if listing is None:
                raise ConflictError(BARE)
            listing.ensure_can_be_edited_by(self._user_id)
        self._world.listings[listing_id] = replace(listing, **changes.chosen())

    async def own(self, statuses: Sequence[ListingStatus], limit: int, offset: int) -> Shelf:
        agreed, sold = self._world.agreed, self._world.sold
        mine = [
            OwnListing(
                it,
                PrivateDetails(
                    agreed.get(it.id),
                    sold.get(it.id),
                    removed_after_report=it.id in self._world.removed,
                ),
            )
            for it in self._world.listings.values()
            if it.seller_id == self._user_id and (not statuses or it.status in statuses)
        ]
        return Shelf(tuple(mine[offset : offset + limit]), len(mine), offset)

    async def withdraw(self, listing_id: UUID) -> None:
        with bare():
            listing = self._world.listings.get(listing_id)
            if listing is None:
                raise NotFoundError(BARE)
            listing.ensure_can_be_withdrawn_by(self._user_id)
        self._world.listings[listing_id] = replace(listing, status=ListingStatus.WITHDRAWN)

    async def record_view(self, listing_id: UUID) -> None:
        self._world.views += 1

    async def report(self, listing_id: UUID, reporter_id: UUID, reason: str) -> None:
        self._world.reports.append((listing_id, reporter_id, reason))


class MemoryThreads:
    def __init__(self, memory: MemoryRepositories) -> None:
        self._world, self._user_id = memory.world, memory.user_id

    async def summaries(self) -> Sequence[ThreadSummary]:
        return [
            self._summary(thread)
            for thread in self._world.threads.values()
            if self._user_id in {thread.buyer_id, thread.seller_id}
        ]

    async def summary(self, thread_id: UUID) -> ThreadSummary | None:
        return next((item for item in await self.summaries() if item.id == thread_id), None)

    async def find(self, thread_id: UUID) -> Thread | None:
        thread = self._world.threads.get(thread_id)
        if thread is None or self._user_id not in {thread.buyer_id, thread.seller_id}:
            return None
        holder = self._world.listings[thread.listing_id].reserved_for_thread_id
        return replace(thread, holds_piece=holder == thread_id)

    async def find_as_buyer(self, listing_id: UUID, buyer_id: UUID) -> UUID | None:
        return next(
            (
                thread.id
                for thread in self._world.threads.values()
                if (thread.listing_id, thread.buyer_id) == (listing_id, buyer_id)
            ),
            None,
        )

    async def messages(self, thread_id: UUID) -> Sequence[Message]:
        return [message for message in self._world.messages if message.thread_id == thread_id]

    async def start(self, listing_id: UUID, note: Note, key: UUID | None) -> UUID:
        if earlier := self._earlier(note, key):
            return earlier.thread_id
        listing = self._world.listings.get(listing_id)
        with bare():
            if listing is None:
                raise NotFoundError(BARE)
            existing = await self.find_as_buyer(listing_id, self._user_id)
            if existing is None:
                listing.ensure_can_be_messaged_by(self._user_id)
        if existing and note.offer:
            await self._require_deal(existing)
        thread_id = existing or uuid4()
        if existing is None:
            self._world.threads[thread_id] = Thread(
                thread_id,
                listing_id,
                self._user_id,
                listing.seller_id,
                ThreadState.OPEN,
                self._world.now,
                self._world.now,
            )
        self._deliver(thread_id, note, key)
        return thread_id

    async def post(self, thread_id: UUID, note: Note, key: UUID | None) -> UUID:
        with bare():
            thread = await self._locked(thread_id)
        if earlier := self._earlier(note, key):
            return earlier.id
        if note.offer:
            await self._require_deal(thread_id)
        else:
            with bare():
                thread.ensure_can_receive_message_from(self._user_id)
        return self._deliver(thread_id, note, key)

    def _earlier(self, note: Note, key: UUID | None) -> Message | None:
        earlier = self._world.sent_keys.get((self._user_id, key)) if key else None
        if earlier and (earlier.body, earlier.offer_amount) != (note.text, note.offer):
            raise ConflictError(BARE)
        return earlier

    def _deliver(self, thread_id: UUID, note: Note, key: UUID | None) -> UUID:
        message = Message(
            id=uuid4(),
            thread_id=thread_id,
            sender_id=self._user_id,
            kind=note.kind,
            body=note.text,
            offer_amount=note.offer,
            offer_state=OfferState.PENDING if note.offer else None,
            sent_at=self._world.now,
            read_at=None,
        )
        if note.offer:
            self._replace_offer(Offer(message.id, thread_id, self._user_id, note.offer))
        self._world.messages.append(message)
        if key:
            self._world.sent_keys[self._user_id, key] = message
        return message.id

    def _replace_offer(self, new: Offer) -> None:
        for offer in list(self._world.offers.values()):
            is_mine = (offer.thread_id, offer.sender_id) == (new.thread_id, new.sender_id)
            if is_mine and offer.state is OfferState.PENDING:
                self._world.offers[offer.message_id] = offer.withdraw(self._user_id)
        self._world.offers[new.message_id] = new

    async def mark_read(self, thread_id: UUID) -> int:
        with bare():
            await self._locked(thread_id)
        return sum(message.sender_id != self._user_id for message in self._world.messages)

    async def find_offer(self, message_id: UUID) -> Offer | None:
        return self._world.offers.get(message_id)

    async def respond_to_offer(self, message_id: UUID, response: OfferResponse) -> None:
        with bare():
            offer = self._world.offers.get(message_id)
            if offer is None:
                raise NotFoundError(BARE)
            answered = offer.respond(self._user_id, response)
        if answered.state is OfferState.ACCEPTED:
            thread = await self._require_deal(offer.thread_id)
            self.hold(thread, ListingStatus.RESERVED)
            self._world.agreed[thread.listing_id] = offer.amount
        self._world.offers[message_id] = answered

    async def withdraw_offer(self, message_id: UUID) -> None:
        with bare():
            offer = self._world.offers.get(message_id)
            if offer is None:
                raise NotFoundError(BARE)
            self._world.offers[message_id] = offer.withdraw(self._user_id)

    async def release(self, thread_id: UUID) -> None:
        with bare():
            thread = await self._locked(thread_id)
            thread.ensure_can_be_released_by(
                self._user_id, self._world.plans_for(thread_id).current
            )
        self.free(thread)

    def free(self, thread: Thread) -> None:
        listing = self._world.listings[thread.listing_id]
        if listing.reserved_for_thread_id == thread.id:
            self._world.agreed.pop(listing.id, None)
            self._world.listings[listing.id] = replace(
                listing, status=ListingStatus.LIVE, reserved_for_thread_id=None
            )

    def hold(self, thread: Thread, status: ListingStatus) -> None:
        listing = self._world.listings[thread.listing_id]
        self._world.listings[listing.id] = replace(
            listing, status=status, reserved_for_thread_id=thread.id
        )

    async def _require_deal(self, thread_id: UUID) -> Thread:
        with bare():
            thread = await self._locked(thread_id)
            thread.ensure_open_for(self._user_id)
            self._world.listings[thread.listing_id].ensure_available_to(thread_id)
        return thread

    async def _locked(self, thread_id: UUID) -> Thread:
        thread = await self.find(thread_id)
        if thread is None:
            raise NotFoundError(BARE)
        return thread

    def _summary(self, thread: Thread) -> ThreadSummary:
        listing = self._world.listings[thread.listing_id]
        return ThreadSummary(
            id=thread.id,
            listing_id=listing.id,
            listing_title=listing.title,
            listing_photo=listing.photos[0] if listing.photos else None,
            listing_status=listing.status,
            ask=listing.ask,
            state=thread.state,
            counterpart_id=thread.counterpart_of(self._user_id),
            counterpart_name="Alex",
            my_role=thread.role_of(self._user_id),
            last_message_body=None,
            last_message_at=thread.last_message_at,
            unread_count=0,
        )


class MemoryHandovers:
    def __init__(self, memory: MemoryRepositories) -> None:
        self._world, self._user_id = memory.world, memory.user_id
        self._threads = MemoryThreads(memory)

    async def find(self, handover_id: UUID) -> Handover | None:
        return self._world.handovers.get(handover_id)

    async def plans_for(self, thread_id: UUID) -> HandoverPlans:
        return self._world.plans_for(thread_id)

    async def propose(self, thread_id: UUID, plan: HandoverPlan) -> UUID:
        with bare():
            thread = await self._threads.find(thread_id)
            if thread is None:
                raise NotFoundError(BARE)
            thread.ensure_open_for(self._user_id)
            self._world.listings[thread.listing_id].ensure_available_to(thread_id)
            current = self._world.plans_for(thread_id).current
            if current:
                current.ensure_can_be_replaced()
        return self._add(thread, plan)

    async def reschedule(self, handover_id: UUID, plan: HandoverPlan) -> UUID:
        with bare():
            handover = self._world.handovers.get(handover_id)
            if handover is None:
                raise NotFoundError(BARE)
            suggestion = self._world.plans_for(handover.thread_id).suggestion
            handover.ensure_can_be_rescheduled_by(self._user_id, suggestion)
        if handover.state is HandoverState.PROPOSED:
            self._world.end_plans(handover.thread_id, HandoverState.PROPOSED)
        return self._add(self._thread(handover), plan)

    def _add(self, thread: Thread, plan: HandoverPlan) -> UUID:
        handover_id = uuid4()
        self._world.handovers[handover_id] = Handover(
            id=handover_id,
            thread_id=thread.id,
            buyer_id=thread.buyer_id,
            seller_id=thread.seller_id,
            proposed_by=self._user_id,
            place_name=plan.place_name,
            place_suburb=plan.place_suburb,
            place_note=plan.place_note,
            at=plan.at,
        )
        return handover_id

    async def agree(self, handover_id: UUID) -> None:
        changed = self._apply(handover_id, lambda it: it.agree(self._user_id, self._world.now))
        self._world.end_plans(changed.thread_id, HandoverState.AGREED)
        self._world.handovers[handover_id] = changed
        thread = self._world.threads[changed.thread_id]
        self._threads.hold(thread, ListingStatus.HANDOVER_ARRANGED)

    async def decline(self, handover_id: UUID) -> None:
        self._apply(handover_id, lambda it: it.decline(self._user_id))

    async def cancel(self, handover_id: UUID) -> None:
        changed = self._apply(handover_id, lambda it: it.cancel(self._user_id))
        left = self._world.plans_for(changed.thread_id).current
        if left and left.state is HandoverState.AGREED:
            return
        self._world.end_plans(changed.thread_id, HandoverState.PROPOSED)
        thread = self._thread(changed)
        is_held_here = self._listing(changed).reserved_for_thread_id == thread.id
        if is_held_here and thread.listing_id in self._world.agreed:
            self._threads.hold(thread, ListingStatus.RESERVED)
        else:
            self._threads.free(thread)

    async def report_no_show(self, handover_id: UUID) -> None:
        now = self._world.now
        changed = self._apply(handover_id, lambda it: it.report_no_show(self._user_id, now))
        self._world.end_plans(changed.thread_id, HandoverState.PROPOSED)
        self._threads.free(self._thread(changed))

    async def confirm(
        self, handover_id: UUID, method: PaymentMethod | None, paid: Money | None
    ) -> HandoverState:
        now = self._world.now
        changed = self._apply(handover_id, lambda it: it.confirm(self._user_id, now, method, paid))
        self._world.end_plans(changed.thread_id, HandoverState.PROPOSED)
        if changed.state is HandoverState.COMPLETED:
            thread = self._world.threads[changed.thread_id]
            self._threads.hold(thread, ListingStatus.SOLD)
            asked = self._world.listings[thread.listing_id].ask
            agreed = self._world.agreed.get(thread.listing_id, asked)
            self._world.sold[thread.listing_id] = changed.paid or agreed
            self._world.threads[thread.id] = replace(thread, state=ThreadState.COMPLETED)
        return changed.state

    def _apply(self, handover_id: UUID, act: Callable[[Handover], Handover]) -> Handover:
        with bare():
            handover = self._world.handovers.get(handover_id)
            if handover is None:
                raise NotFoundError(BARE)
            changed = act(handover)
            if changed.state is HandoverState.AGREED:
                self._listing(handover).ensure_available_to(handover.thread_id)
        self._world.handovers[handover_id] = changed
        return changed

    def _thread(self, handover: Handover) -> Thread:
        return self._world.threads[handover.thread_id]

    def _listing(self, handover: Handover) -> Listing:
        return self._world.listings[self._world.threads[handover.thread_id].listing_id]


class MemoryBlocks:
    def __init__(self, memory: MemoryRepositories) -> None:
        self._world, self._user_id = memory.world, memory.user_id

    async def blocked_by(self, user_id: UUID) -> Sequence[BlockedPerson]:
        return [
            BlockedPerson(blocked, "Alex", NOW)
            for blocker, blocked in self._world.blocks
            if blocker == user_id
        ]

    async def block(self, user_id: UUID) -> None:
        self._world.blocks.append((self._user_id, user_id))

    async def unblock(self, user_id: UUID) -> None:
        self._world.blocks.remove((self._user_id, user_id))


class MemoryPhotos:
    async def sign(self, photos: Iterable[PhotoPath]) -> Mapping[PhotoPath, str]:
        return {photo: f"https://photos.test/{photo.value}" for photo in photos}

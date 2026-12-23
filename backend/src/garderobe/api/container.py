"""Builds the shared parts once, and the services for each signed-in person."""

from __future__ import annotations

from dataclasses import dataclass

import httpx

from garderobe.api.auth import Caller, SigningKeys, TokenVerifier
from garderobe.api.rate_limits import InMemoryRateLimiter, RateLimiter, UpstashRateLimiter
from garderobe.config import Settings
from garderobe.domain.pricing import PriceEstimator
from garderobe.domain.suburbs import SuburbDirectory
from garderobe.providers.stripe_identity import StripeIdentityProvider
from garderobe.repositories.protocols import IdentityProvider
from garderobe.repositories.session import SupabaseSession
from garderobe.repositories.supabase import (
    SupabaseBlockRepository,
    SupabaseComparableRepository,
    SupabaseGarmentRepository,
    SupabaseHandoverRepository,
    SupabaseIdentityCheckRepository,
    SupabaseListingRepository,
    SupabasePhotoSigner,
    SupabaseProfileRepository,
    SupabaseThreadRepository,
)
from garderobe.services.conversations import ConversationService
from garderobe.services.handovers import HandoverService
from garderobe.services.identity import IdentityCheckService, IdentityEventService
from garderobe.services.listings import ListingService
from garderobe.services.nearby import NearbyService
from garderobe.services.pricing import PricingService
from garderobe.services.profiles import ProfileService
from garderobe.services.safety import SafetyService
from garderobe.services.trading import RecentConfirmations, TradingGate


@dataclass(frozen=True, slots=True)
class Services:
    """Every use case, acting as one signed-in person."""

    listings: ListingService
    nearby: NearbyService
    conversations: ConversationService
    handovers: HandoverService
    pricing: PricingService
    safety: SafetyService
    identity: IdentityCheckService
    profiles: ProfileService


class Container:
    """Owns the pooled HTTP client, the key cache and the rate limiter."""

    def __init__(
        self,
        settings: Settings,
        transport: httpx.AsyncBaseTransport | None = None,
        identity: IdentityProvider | None = None,
    ) -> None:
        self._settings = settings
        self._anon_key = settings.supabase_anon_key.get_secret_value()
        self._http = httpx.AsyncClient(
            timeout=httpx.Timeout(settings.supabase_timeout_seconds, connect=3.0),
            transport=transport
            or httpx.AsyncHTTPTransport(
                retries=1,
                limits=httpx.Limits(max_connections=100, max_keepalive_connections=40),
            ),
        )
        base_url = settings.supabase_base_url
        self._suburbs = SuburbDirectory.adelaide()
        self._estimator = PriceEstimator()
        self._confirmations = RecentConfirmations()
        self.verifier = TokenVerifier(
            self._http,
            base_url=base_url,
            anon_key=self._anon_key,
            keys=SigningKeys(self._http, f"{base_url}/auth/v1/.well-known/jwks.json"),
        )
        self.rate_limiter = self._build_rate_limiter()
        self._identity = identity or self._build_identity_provider()
        self.identity_events = IdentityEventService(provider=self._identity)

    def services_for(self, caller: Caller) -> Services:
        session = SupabaseSession(
            self._http,
            base_url=self._settings.supabase_base_url,
            anon_key=self._anon_key,
            access_token=caller.access_token,
        )
        identity_mode = self._identity.mode if self._identity else None
        listings = SupabaseListingRepository(session)
        garments = SupabaseGarmentRepository(session)
        profiles = SupabaseProfileRepository(session, identity_mode=identity_mode)
        threads = SupabaseThreadRepository(session)
        handovers = SupabaseHandoverRepository(session)
        photos = SupabasePhotoSigner(session)
        checks = SupabaseIdentityCheckRepository(session)
        gate = TradingGate(
            profiles=profiles,
            checks=checks,
            identity_mode=identity_mode,
            confirmations=self._confirmations,
            born=caller.born,
        )
        return Services(
            listings=ListingService(
                listings=listings,
                garments=garments,
                profiles=profiles,
                threads=threads,
                photos=photos,
                suburbs=self._suburbs,
                gate=gate,
            ),
            nearby=NearbyService(
                listings=listings, profiles=profiles, photos=photos, suburbs=self._suburbs
            ),
            conversations=ConversationService(
                threads=threads,
                handovers=handovers,
                listings=listings,
                profiles=profiles,
                photos=photos,
                gate=gate,
            ),
            handovers=HandoverService(
                handovers=handovers, threads=threads, listings=listings, gate=gate
            ),
            pricing=PricingService(
                garments=garments,
                comparables=SupabaseComparableRepository(session),
                estimator=self._estimator,
            ),
            safety=SafetyService(blocks=SupabaseBlockRepository(session), listings=listings),
            identity=IdentityCheckService(
                provider=self._identity,
                checks=checks,
                gate=gate,
            ),
            profiles=ProfileService(profiles=profiles, suburbs=self._suburbs),
        )

    async def close(self) -> None:
        await self._http.aclose()
        if self._identity:
            await self._identity.close()

    def _build_identity_provider(self) -> IdentityProvider | None:
        identity = self._settings.identity
        if identity is None:
            return None
        return StripeIdentityProvider(
            api_key=identity.key,
            webhook_secret=identity.webhook_secret,
            return_url=identity.return_url,
            mode=identity.mode,
        )

    def _build_rate_limiter(self) -> RateLimiter:
        url = self._settings.upstash_redis_rest_url
        token = self._settings.upstash_redis_rest_token
        if url is None or token is None:
            return InMemoryRateLimiter()
        return UpstashRateLimiter(self._http, url=str(url), token=token.get_secret_value())

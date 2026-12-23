"""Sliding-window rate limits, with the same allowances as the TypeScript actions."""

from __future__ import annotations

import logging
import math
import time
from collections import OrderedDict, deque
from collections.abc import Callable
from dataclasses import dataclass
from typing import Protocol
from uuid import UUID

import httpx

from garderobe.domain.errors import RateLimitedError

logger = logging.getLogger(__name__)

UPSTASH_TIMEOUT_SECONDS = 0.8


@dataclass(frozen=True, slots=True)
class Limit:
    action: str
    requests: int
    window_seconds: int


CREATE_LISTING = Limit("local-listing-create", 10, 3600)
EDIT_LISTING = Limit("local-listing-edit", 60, 3600)
START_THREAD = Limit("local-thread-start", 20, 3600)
# Messages and offers share one allowance, as they did in the TypeScript service.
SEND_MESSAGE = Limit("local-thread-message", 60, 3600)
PROPOSE_HANDOVER = Limit("local-handover-propose", 20, 3600)
REPORT_NO_SHOW = Limit("local-handover-no-show", 10, 3600)
REPORT_LISTING = Limit("local-listing-report", 10, 3600)
START_IDENTITY_CHECK = Limit("identity-check", 3, 86_400)
REMOVE_IDENTITY_CHECK = Limit("identity-remove", 10, 3600)


class RateLimiter(Protocol):
    async def check(self, limit: Limit, user_id: UUID) -> None:
        """Raise RateLimitedError when this person has used the whole allowance."""
        ...


class InMemoryRateLimiter:
    """Counts within one process, which suits development and a single instance."""

    def __init__(self, clock: Callable[[], float] = time.monotonic, capacity: int = 50_000) -> None:
        self._clock = clock
        self._capacity = capacity
        self._attempts: OrderedDict[tuple[str, UUID], deque[float]] = OrderedDict()

    async def check(self, limit: Limit, user_id: UUID) -> None:
        now = self._clock()
        attempts = self._attempts.setdefault((limit.action, user_id), deque())
        self._attempts.move_to_end((limit.action, user_id))
        while len(self._attempts) > self._capacity:
            self._attempts.popitem(last=False)
        while attempts and now - attempts[0] >= limit.window_seconds:
            attempts.popleft()
        if len(attempts) >= limit.requests:
            raise RateLimitedError(max(1, math.ceil(attempts[0] + limit.window_seconds - now)))
        attempts.append(now)


class UpstashRateLimiter:
    """Shares the counts between instances, and allows the request when Upstash fails."""

    def __init__(
        self,
        http: httpx.AsyncClient,
        *,
        url: str,
        token: str,
        clock: Callable[[], float] = time.time,
    ) -> None:
        self._http = http
        self._url = url.rstrip("/")
        self._headers = {"Authorization": f"Bearer {token}"}
        self._clock = clock

    async def check(self, limit: Limit, user_id: UUID) -> None:
        now = self._clock()
        window = int(now // limit.window_seconds)
        elapsed = (now % limit.window_seconds) / limit.window_seconds
        prefix = f"pw:rl:py:{limit.action}:{user_id}"
        try:
            response = await self._http.post(
                f"{self._url}/multi-exec",
                headers=self._headers,
                json=[
                    ["INCR", f"{prefix}:{window}"],
                    ["EXPIRE", f"{prefix}:{window}", limit.window_seconds * 2],
                    ["GET", f"{prefix}:{window - 1}"],
                ],
                timeout=UPSTASH_TIMEOUT_SECONDS,
            )
            response.raise_for_status()
            current, _, previous = (entry["result"] for entry in response.json())
            used = int(current) + int(previous or 0) * (1 - elapsed)
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            logger.warning("The rate limit for %s could not be checked.", limit.action)
            return
        if used > limit.requests:
            raise RateLimitedError(max(1, math.ceil(limit.window_seconds * (1 - elapsed))))

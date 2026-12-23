"""FastAPI dependencies shared by the routers."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from typing import Annotated, cast

from fastapi import Depends, Request

from garderobe.api.auth import Caller
from garderobe.api.container import Container, Services
from garderobe.api.rate_limits import Limit
from garderobe.domain.errors import UnauthenticatedError


def get_container(request: Request) -> Container:
    return cast(Container, request.app.state.container)


async def get_caller(
    request: Request, container: Annotated[Container, Depends(get_container)]
) -> Caller:
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise UnauthenticatedError("Please sign in to continue.")
    return await container.verifier.verify(token.strip())


CurrentCaller = Annotated[Caller, Depends(get_caller)]


def get_services(
    caller: CurrentCaller, container: Annotated[Container, Depends(get_container)]
) -> Services:
    return container.services_for(caller)


CurrentServices = Annotated[Services, Depends(get_services)]


def limited(limit: Limit) -> Callable[[Caller, Container], Awaitable[None]]:
    """Count a request against an allowance before the route runs."""

    async def check(
        caller: CurrentCaller, container: Annotated[Container, Depends(get_container)]
    ) -> None:
        await container.rate_limiter.check(limit, caller.user_id)

    return check

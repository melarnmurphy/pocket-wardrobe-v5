"""The application factory."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from garderobe.api.container import Container
from garderobe.api.errors import install_error_handlers
from garderobe.api.middleware import RequestIdMiddleware
from garderobe.api.routers import handovers, identity, listings, pricing, profile, safety, threads
from garderobe.config import Settings


def build_app(settings: Settings, container: Container | None = None) -> FastAPI:
    """Assemble the service. Tests pass their own container to stay off the network."""
    logging.basicConfig(level=settings.log_level)
    # httpx logs whole addresses at INFO, which would put record IDs in the log.
    # Stripe logs message bodies at DEBUG, which would add birth dates and session addresses.
    for name in ("httpx", "httpcore", "stripe"):
        logging.getLogger(name).setLevel(logging.WARNING)
    shared = container or Container(settings)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        yield
        await shared.close()

    app = FastAPI(
        title="Garderobe",
        lifespan=lifespan,
        docs_url="/docs" if settings.enable_docs else None,
        redoc_url=None,
        openapi_url="/openapi.json" if settings.enable_docs else None,
    )
    app.state.container = shared
    app.add_middleware(RequestIdMiddleware)
    install_error_handlers(app)

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    for module in (listings, pricing, threads, handovers, safety, identity, profile):
        app.include_router(module.router, prefix="/v1")
    return app

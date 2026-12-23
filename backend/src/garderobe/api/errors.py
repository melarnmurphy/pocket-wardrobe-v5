"""Turns every failure into the error shape in the HTTP contract."""

from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from garderobe.domain.errors import DomainError, RateLimitedError

logger = logging.getLogger(__name__)

STATUS_BY_CODE = {
    "unauthenticated": 401,
    "forbidden": 403,
    "age_check_required": 403,
    "age_restricted": 403,
    "not_found": 404,
    "conflict": 409,
    "invalid": 422,
    "rate_limited": 429,
    "unavailable": 503,
}


def error_response(
    status: int, code: str, message: str, headers: dict[str, str] | None = None
) -> JSONResponse:
    return JSONResponse(
        {"error": {"code": code, "message": message}}, status_code=status, headers=headers
    )


async def _domain_error(_: Request, error: Exception) -> JSONResponse:
    if not isinstance(error, DomainError):
        raise error
    headers = (
        {"Retry-After": str(error.retry_after_seconds)}
        if isinstance(error, RateLimitedError)
        else None
    )
    return error_response(STATUS_BY_CODE[error.code], error.code, error.message, headers)


async def _validation_error(_: Request, error: Exception) -> JSONResponse:
    """Name the field without repeating what the person typed."""
    if not isinstance(error, RequestValidationError):
        raise error
    issues = error.errors()
    location: list[object] = list(issues[0]["loc"]) if issues else []
    field = str(location[1]).replace("_", " ") if len(location) > 1 else ""
    detail = f"Check the {field} and try again." if field else "Check the details and try again."
    return error_response(422, "invalid", f"Some of those details are not valid. {detail}")


async def _http_error(_: Request, error: Exception) -> JSONResponse:
    if not isinstance(error, HTTPException):
        raise error
    if error.status_code == 404:
        return error_response(404, "not_found", "That could not be found.")
    if error.status_code == 405:
        return error_response(405, "invalid", "That action is not available here.")
    return error_response(error.status_code, "invalid", "That request could not be read.")


async def _unexpected_error(request: Request, error: Exception) -> JSONResponse:
    request_id = getattr(request.state, "request_id", "")
    logger.error("Unexpected failure. request_id=%s", request_id, exc_info=error)
    return error_response(
        500,
        "internal",
        "Something went wrong on our side. Please try again shortly.",
        {"X-Request-ID": request_id},
    )


def install_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(DomainError, _domain_error)
    app.add_exception_handler(RequestValidationError, _validation_error)
    app.add_exception_handler(HTTPException, _http_error)
    app.add_exception_handler(Exception, _unexpected_error)

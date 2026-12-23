"""Refusals raised by the business rules. Every message is safe to show to a person."""

from typing import ClassVar


class DomainError(Exception):
    """The base for a refusal that a person can read and act on."""

    code: ClassVar[str] = "invalid"

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class NotFoundError(DomainError):
    code = "not_found"


class ForbiddenError(DomainError):
    code = "forbidden"


class ConflictError(DomainError):
    code = "conflict"


class InvalidError(DomainError):
    code = "invalid"


class AgeCheckRequiredError(DomainError):
    code = "age_check_required"

    def __init__(self) -> None:
        super().__init__(
            "Local buying and selling is for people aged 18 or over. "
            "Please confirm your age to continue."
        )


class AgeRestrictedError(DomainError):
    code = "age_restricted"

    def __init__(self) -> None:
        super().__init__(
            "Local buying and selling opens when you turn 18. "
            "The rest of Garderobe is still yours to use."
        )


class RateLimitedError(DomainError):
    code = "rate_limited"

    def __init__(self, retry_after_seconds: int) -> None:
        super().__init__("Too many attempts. Please try again later.")
        self.retry_after_seconds = retry_after_seconds


class UnauthenticatedError(DomainError):
    code = "unauthenticated"

    def __init__(self, message: str = "Your session has expired. Please sign in again.") -> None:
        super().__init__(message)


class UnavailableError(DomainError):
    code = "unavailable"

    def __init__(
        self, message: str = "Garderobe could not be reached just now. Please try again shortly."
    ) -> None:
        super().__init__(message)

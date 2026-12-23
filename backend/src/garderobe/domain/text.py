"""Validation shared by every free-text field."""

from garderobe.domain.errors import InvalidError


def required_text(value: str, *, label: str, maximum: int) -> str:
    """Return the trimmed text, or refuse it when it is empty or too long."""
    cleaned = value.strip()
    if not cleaned:
        raise InvalidError(f"{label} cannot be empty.")
    if len(cleaned) > maximum:
        raise InvalidError(f"{label} cannot be longer than {maximum} characters.")
    return cleaned


def optional_text(value: str | None, *, label: str, maximum: int) -> str | None:
    """Return the trimmed text, or None when nothing was written."""
    if value is None or not value.strip():
        return None
    return required_text(value, label=label, maximum=maximum)

"""The owned piece that a listing or a price guide is about."""

from __future__ import annotations

from dataclasses import dataclass
from uuid import UUID

from garderobe.domain.errors import ConflictError, NotFoundError
from garderobe.domain.money import Money
from garderobe.domain.photos import PhotoPath


@dataclass(frozen=True, slots=True)
class GarmentImage:
    path: PhotoPath
    is_cutout: bool = False


@dataclass(frozen=True, slots=True)
class Garment:
    id: UUID
    owner_id: UUID
    title: str | None
    brand: str | None
    category: str
    subcategory: str | None
    size: str | None
    wear_count: int
    paid: Money | None
    is_archived: bool = False
    images: tuple[GarmentImage, ...] = ()

    def ensure_owned_by(self, user_id: UUID) -> None:
        """Refuse as though the piece did not exist, so that nothing is revealed about it."""
        if self.owner_id != user_id:
            raise NotFoundError("That piece could not be found.")

    def ensure_can_be_listed_by(self, user_id: UUID) -> None:
        self.ensure_owned_by(user_id)
        if self.is_archived:
            raise ConflictError("That piece is no longer in your wardrobe.")

    @property
    def display_title(self) -> str:
        return self.title or self.subcategory or self.category

    @property
    def default_photos(self) -> tuple[PhotoPath, ...]:
        """Return the piece's own photos with cut-outs first."""
        ordered = sorted(self.images, key=lambda image: not image.is_cutout)
        return tuple(image.path for image in ordered)

    @property
    def cost_per_wear(self) -> Money | None:
        """Return None when the price is unknown, because a guess would mislead."""
        return self.paid.per(self.wear_count) if self.paid else None

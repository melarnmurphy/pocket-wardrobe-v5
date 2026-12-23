"""Where a listing photo is stored, and who may use it."""

from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from uuid import UUID

from garderobe.domain.errors import InvalidError


class Bucket(StrEnum):
    ORIGINALS = "garment-originals"
    CUTOUTS = "garment-cutouts"


_CUTOUT_FOLDERS = frozenset({"draft-crops", "pipeline-cutouts"})


@dataclass(frozen=True, slots=True)
class PhotoPath:
    """A storage path, whose bucket is known from the folder after the user ID.

    This matches garmentImageBucket in lib/domain/wardrobe/signed-urls.ts.
    """

    value: str

    @property
    def bucket(self) -> Bucket:
        folders = self.value.split("/")
        in_cutouts = len(folders) > 1 and folders[1] in _CUTOUT_FOLDERS
        return Bucket.CUTOUTS if in_cutouts else Bucket.ORIGINALS

    def belongs_to(self, user_id: UUID) -> bool:
        parts = self.value.split("/")
        return len(parts) > 1 and parts[0] == str(user_id) and not {"", ".", ".."} & set(parts)

    def ensure_belongs_to(self, user_id: UUID) -> None:
        if not self.belongs_to(user_id):
            raise InvalidError("A listing can only use photos that you uploaded.")

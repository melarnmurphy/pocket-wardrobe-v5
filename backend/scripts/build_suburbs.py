"""Build data/suburbs.json from the South Australian Government's locality boundaries.

The README beside the data gives the source, its licence and the download command.

    python3 -I scripts/build_suburbs.py <downloaded.json> src/garderobe/data/suburbs.json
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

# The source writes every name in capitals. These are the names that ordinary title case
# gets wrong, spelled as the Australian Bureau of Statistics spells them.
SPELLINGS = {
    "BAY OF SHOALS": "Bay of Shoals",
    "CHAIN OF PONDS": "Chain of Ponds",
    "KINGSTON SE": "Kingston SE",
    "LAKE MACFARLANE": "Lake MacFarlane",
    "MACDONALD PARK": "MacDonald Park",
    "MACGILLIVRAY": "MacGillivray",
    "OB FLAT": "OB Flat",
    "PORT MACDONNELL": "Port MacDonnell",
    "SHEA-OAK LOG": "Shea-oak Log",
}
FEWEST_EXPECTED = 1_800
# South Australia with its islands: south, north, west and east.
SOUTH, NORTH, WEST, EAST = -38.1, -25.9, 128.9, 141.1

_NAME = re.compile(r"[A-Z]+(?:[ '-][A-Z]+)*")
_POSTCODE = re.compile(r"[0-9]{4}")


def readable_name(capitals: str) -> str:
    """Turn a name in capitals into the way that it is normally written."""
    if spelling := SPELLINGS.get(capitals):
        return spelling
    titled = re.sub(r"[A-Z]+", lambda word: word[0].capitalize(), capitals)
    return re.sub(r"\bMc([a-z])", lambda letter: "Mc" + letter[1].upper(), titled)


def build(source: dict[str, Any], fewest: int = FEWEST_EXPECTED) -> list[dict[str, Any]]:
    """Return one row for each locality, or stop when the source looks wrong."""
    if "error" in source or source.get("exceededTransferLimit"):
        raise ValueError("The download is an error or only part of the list.")
    rows: dict[str, dict[str, Any]] = {}
    for feature in source["features"]:
        name, postcode = feature["attributes"]["suburb"], feature["attributes"]["postcode"]
        lat, lng = feature["centroid"]["y"], feature["centroid"]["x"]
        if not _NAME.fullmatch(name) or not _POSTCODE.fullmatch(postcode):
            raise ValueError(f"Unexpected name or postcode: {name!r}, {postcode!r}")
        if not (SOUTH < lat < NORTH and WEST < lng < EAST):
            raise ValueError(f"{name} is outside South Australia.")
        if name in rows:
            raise ValueError(f"{name} appears twice, so a saved name would be ambiguous.")
        rows[name] = {
            "name": readable_name(name),
            "postcode": postcode,
            "lat": round(lat, 3),
            "lng": round(lng, 3),
        }
    if len(rows) < fewest:
        raise ValueError(f"Only {len(rows)} localities were found.")
    return [rows[name] for name in sorted(rows)]


def render(rows: list[dict[str, Any]]) -> str:
    """Write one row on each line, so that a later edition gives a readable diff."""
    lines = (json.dumps(row, separators=(",", ":")) for row in rows)
    return "[\n" + ",\n".join(lines) + "\n]\n"


def main(arguments: list[str]) -> None:
    if len(arguments) != 2:
        raise SystemExit("Usage: build_suburbs.py <downloaded.json> <suburbs.json>")
    source, target = map(Path, arguments)
    rows = build(json.loads(source.read_text(encoding="utf-8")))
    target.write_text(render(rows), encoding="utf-8")
    print(f"Wrote {len(rows)} localities.")


if __name__ == "__main__":
    main(sys.argv[1:])

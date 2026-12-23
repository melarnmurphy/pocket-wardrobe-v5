import { expect, it } from "vitest";
import { coverPieces } from "@/lib/domain/outfits/cover-pieces";

it("gives each place on the cover the first piece that fits it, and leaves the rest empty", () => {
  const shoes = { role: "shoes" as const };
  const dress = { role: "dress" as const };
  expect(coverPieces([shoes, dress])).toEqual([dress, null, shoes, null]);
});

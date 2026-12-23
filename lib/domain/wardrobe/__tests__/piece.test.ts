import { describe, expect, it } from "vitest";
import { isCentredCategory, unavailableReason } from "@/lib/domain/wardrobe/piece";
import { readImportSummary } from "@/lib/domain/wardrobe/import-summary";

describe("unavailableReason", () => {
  it("says nothing about a piece that can be worn", () => {
    expect(unavailableReason({ availability: "wearable", seasonally_stored_at: null })).toBeNull();
  });

  it("puts seasonal storage ahead of the availability", () => {
    expect(unavailableReason({ availability: "in the wash", seasonally_stored_at: null })).toBe("in the wash");
    expect(unavailableReason({ availability: "wearable", seasonally_stored_at: "2026-05-01T00:00:00Z" })).toBe("stored");
  });
});

it("centres the pieces that do not hang", () => {
  expect(["shoes", "bags", "coat"].map(isCentredCategory)).toEqual([true, true, false]);
});

describe("readImportSummary", () => {
  const metadata = {
    source_type: "product_url",
    import_summary: {
      source_label: "Country Road",
      title: { value: "Trench", source: "retailer metadata" },
      brand: { value: "Country Road", source: "hostname fallback" },
      price: { value: 249, currency: "AUD", source: "retailer metadata" }
    }
  };

  it("notes the origin of a guess, and stays quiet about what the shop said", () => {
    expect(readImportSummary(metadata)).toEqual({
      shop: "Country Road",
      facts: [
        { label: "title", value: "Trench", note: null },
        { label: "brand", value: "Country Road", note: "guessed from the web address" },
        { label: "price", value: null, price: { amount: 249, currency: "AUD" }, note: null }
      ]
    });
  });

  it("ignores a piece that did not come from a link", () => {
    expect(readImportSummary({ ...metadata, source_type: "receipt" })).toBeNull();
    expect(readImportSummary(null)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import type { PendingDraft } from "@/lib/domain/ingestion/service";
import {
  confidenceCue,
  cropToFrame,
  draftEditFrom,
  fieldsToCheck,
  groupDraftsByImport,
  needsChecking,
  toAcceptedDraft
} from "@/lib/domain/wardrobe/draft-review";

const draft = (payload: Partial<PendingDraft["payload"]> = {}, rest: Partial<PendingDraft> = {}) =>
  ({
    id: "draft-1",
    sourceId: "source-1",
    created_at: "2026-05-01T00:00:00Z",
    source_created_at: null,
    ...rest,
    payload: { title: "", tag: "wool coat", category: "coat", colour: "camel", style: "", confidence: 0.9, ...payload }
  }) as PendingDraft;

describe("confidenceCue", () => {
  it("leaves a sure or unscored reading unmarked", () => {
    expect(confidenceCue(undefined)).toBeNull();
    expect(confidenceCue(0.8, "ai_vision")).toBeNull();
  });

  it("marks a reading from a half up to the sure line as unsure, with its origin", () => {
    expect(confidenceCue(0.5, "ai_text")?.level).toBe("unsure");
    expect(confidenceCue(0.65, "ai_text")).toEqual({ level: "unsure", note: "read from the text, 65% sure" });
  });

  it("marks anything lower as doubtful", () => {
    expect(confidenceCue(0.3, "ai_vision")).toEqual({ level: "doubtful", note: "read from the photo, 30% sure" });
  });

  it("still names an origin it does not know, and admits when there is none", () => {
    expect(confidenceCue(0.4, "custom_source")?.note).toBe("custom source, 40% sure");
    expect(confidenceCue(0.3)?.note).toBe("a guess, 30% sure");
  });
});

describe("checking a draft", () => {
  it("asks only about the uncertain fields", () => {
    const uncertain = draft({ field_confidence: { colour: 0.4, material: 0.95 } });
    expect(needsChecking(uncertain)).toBe(true);
    expect(fieldsToCheck(uncertain)).toEqual(["colour"]);
  });

  it("gives an unscored field the score of the whole draft", () => {
    expect(fieldsToCheck(draft({ confidence: 0.5, field_confidence: { colour: 0.95 } }))).not.toContain("colour");
    expect(fieldsToCheck(draft({ confidence: 0.5 }))).toContain("title");
  });

  it("lets a confident draft through", () => {
    expect(needsChecking(draft({ field_confidence: { colour: 0.9 } }))).toBe(false);
  });
});

describe("accepting a draft", () => {
  it("falls back to the tag for a name, and leaves an empty price out", () => {
    const accepted = toAcceptedDraft("draft-1", draftEditFrom(draft()));
    expect(accepted).toMatchObject({ title: "wool coat", purchase_price: undefined, purchase_currency: undefined });
  });

  it("sends a price as a number, with its currency in capitals", () => {
    const edit = { ...draftEditFrom(draft({ purchase_price: 89.5 })), purchase_currency: " aud " };
    expect(toAcceptedDraft("draft-1", edit)).toMatchObject({ purchase_price: 89.5, purchase_currency: "AUD" });
  });
});

describe("groupDraftsByImport", () => {
  it("puts the newest import first and keeps the others together", () => {
    const old = draft({}, { id: "old", sourceId: "a" });
    const fresh = draft({}, { id: "new", sourceId: "b", source_created_at: "2026-06-01T00:00:00Z" });
    expect(groupDraftsByImport([old, fresh]).map((group) => [group.key, group.drafts.map(({ id }) => id)])).toEqual([
      ["latest", ["new"]],
      ["earlier", ["old"]]
    ]);
    expect(groupDraftsByImport([])).toEqual([]);
  });
});

describe("cropToFrame", () => {
  it("fills the frame with the garment and never shows past the edge of the photo", () => {
    const placed = cropToFrame([900, 0, 1000, 100], { width: 1000, height: 1000 }, { width: 100, height: 100 });
    expect(placed).toEqual({ width: 1000, height: 1000, offsetX: 900, offsetY: 0 });
  });
});

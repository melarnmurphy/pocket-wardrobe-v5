import { describe, expect, it } from "vitest";
import { photoBatchesFromJobRows } from "@/lib/domain/ingestion/batch";

const jobRow = {
  id: "8b2c6c2e-4e0a-4b1a-9c3d-1f2a3b4c5d6e",
  status: "succeeded",
  done_count: 3,
  total_count: 3,
  draft_ids: ["1b2c6c2e-4e0a-4b1a-9c3d-1f2a3b4c5d6e"],
  error_message: null,
  created_at: "2026-12-09T02:00:00.000Z"
};

describe("photoBatchesFromJobRows", () => {
  it("accepts wardrobe list rows that do not include failed_items", () => {
    const batches = photoBatchesFromJobRows([jobRow, { ...jobRow, id: "9b2c6c2e-4e0a-4b1a-9c3d-1f2a3b4c5d6e" }]);

    expect(batches).toHaveLength(2);
    expect(batches[0]?.failed_items).toEqual([]);
    expect(batches[1]?.failed_items).toEqual([]);
  });
});

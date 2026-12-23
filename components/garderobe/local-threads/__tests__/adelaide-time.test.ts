import { describe, expect, it } from "vitest";
import { fromAdelaideFields, toAdelaideFields } from "@/components/garderobe/local-threads/adelaide-time";

describe("Adelaide times", () => {
  it.each([
    ["2027-01-09", "14:00", "2027-01-09T03:30:00.000Z"], // Daylight saving, UTC+10:30.
    ["2027-07-10", "14:00", "2027-07-10T04:30:00.000Z"], // Standard time, UTC+9:30.
    ["2027-04-04", "10:00", "2027-04-04T00:30:00.000Z"], // Hours after the clocks go back.
    ["2026-10-04", "10:00", "2026-10-03T23:30:00.000Z"] // Hours after the clocks go forward.
  ])("turns %s %s into %s, then back again", (date, time, instant) => {
    expect(fromAdelaideFields(date, time)).toBe(instant);
    expect(toAdelaideFields(new Date(instant))).toEqual({ date, time });
  });

  it("returns null for a missing value", () => {
    expect(fromAdelaideFields("", "14:00")).toBeNull();
    expect(fromAdelaideFields("2027-01-09", "")).toBeNull();
  });
});

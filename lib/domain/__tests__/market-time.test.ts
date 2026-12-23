import { describe, expect, it } from "vitest";
import { greetingForHour, marketTime } from "@/lib/domain/market-time";

describe("marketTime", () => {
  it("is already the next day in Adelaide late in the UTC evening", () => {
    // Daylight saving puts Adelaide at UTC+10:30 in December and UTC+9:30 in July.
    expect(marketTime(new Date("2026-12-22T22:00:00Z"))).toEqual({ dateIso: "2026-12-23", hour: 8 });
    expect(marketTime(new Date("2026-07-01T14:00:00Z"))).toEqual({ dateIso: "2026-07-01", hour: 23 });
  });

  it("reads midnight as hour zero", () => {
    expect(marketTime(new Date("2026-12-22T13:30:00Z"))).toEqual({ dateIso: "2026-12-23", hour: 0 });
  });
});

describe("greetingForHour", () => {
  it("follows the time of day", () => {
    expect([6, 12, 17, 18, 23].map(greetingForHour)).toEqual([
      "good morning",
      "good afternoon",
      "good afternoon",
      "good evening",
      "good evening"
    ]);
  });
});

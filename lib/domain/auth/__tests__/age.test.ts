import { describe, expect, it } from "vitest";
import { ageOn, checkAccountAge, todayInAdelaide } from "@/lib/domain/auth/age";

describe("todayInAdelaide", () => {
  it("uses the Adelaide date, which can be a day ahead of UTC", () => {
    expect(todayInAdelaide(new Date("2026-12-23T13:29:00Z"))).toBe("2026-12-23");
    expect(todayInAdelaide(new Date("2026-12-23T13:30:00Z"))).toBe("2026-12-24");
    expect(todayInAdelaide(new Date("2026-07-01T14:30:00Z"))).toBe("2026-07-02");
  });
});

describe("ageOn", () => {
  it.each([
    ["2010-12-24", "2026-12-23", 15],
    ["2010-12-23", "2026-12-23", 16],
    ["2010-12-22", "2026-12-23", 16],
    ["2026-12-23", "2026-12-23", 0]
  ])("someone born %s is on %s aged %i", (born, today, age) => expect(ageOn(born, today)).toBe(age));

  it("moves a 29 February birthday to 1 March in a year without one", () => {
    expect(ageOn("2008-02-29", "2024-02-28")).toBe(15);
    expect(ageOn("2008-02-29", "2024-02-29")).toBe(16);
    expect(ageOn("2008-02-29", "2026-02-28")).toBe(17);
    expect(ageOn("2008-02-29", "2026-03-01")).toBe(18);
  });

  it.each(["2026-12-24", "1026-05-01", "1905-01-01", "2025-02-29", "2010-13-01", "0000-00-00", "23/12/2010", ""])(
    "has no answer for %j",
    (born) => expect(ageOn(born, "2026-12-23")).toBeNull()
  );
});

describe("checkAccountAge", () => {
  const now = new Date("2026-12-23T02:00:00Z");

  it("separates a date that is too recent from one that cannot be right", () => {
    expect(checkAccountAge("2010-12-23", now)).toBe("allowed");
    expect(checkAccountAge("2010-12-24", now)).toBe("under_age");
    expect(checkAccountAge("2027-01-01", now)).toBe("invalid");
  });
});

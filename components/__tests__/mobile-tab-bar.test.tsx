// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { location } = vi.hoisted(() => ({ location: { pathname: "/wardrobe" } }));
vi.mock("next/navigation", () => ({ usePathname: () => location.pathname }));
vi.mock("@/app/auth/actions", () => ({ signOutAction: vi.fn() }));

import { MobileTabBar } from "@/components/mobile-tab-bar";

const COUNTS = { wardrobe: 12, looks: 3, wishlist: 4, letGo: 0, nearby: 0, handovers: 0 };
const ACCOUNT = { email: "sam@example.test", displayName: "Sam", planTier: "free" as const, isAdmin: false };

async function show({ handovers = 0, isAdmin = false } = {}) {
  await act(async () => {
    render(
      <MobileTabBar
        counts={Promise.resolve({ ...COUNTS, handovers })}
        account={Promise.resolve({ ...ACCOUNT, isAdmin })}
      />
    );
  });
}
const openMe = () => act(async () => void fireEvent.click(screen.getByRole("button", { name: "me" })));

beforeEach(() => {
  location.pathname = "/wardrobe";
});
afterEach(cleanup);

describe("MobileTabBar", () => {
  it.each([
    ["/wardrobe", "wardrobe"],
    ["/lookbook", "looks"],
    ["/local/mine", "resale"],
    ["/local/threads", "resale"]
  ])("marks one tab on %s", async (pathname, name) => {
    location.pathname = pathname;
    await show();
    const current = screen.getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual([name]);
  });

  it("is not on a page that has its own way back", async () => {
    location.pathname = "/local/threads/1";
    await show();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("says when a handover is waiting", async () => {
    await show({ handovers: 2 });
    expect(screen.getByRole("link", { name: "a handover needs you, resale" })).toBeInTheDocument();
  });

  it("reaches every other place from the me sheet, and closes on the way", async () => {
    await show();
    await openMe();
    const sheet = within(screen.getByRole("dialog", { name: "sam" }));
    expect(sheet.getByRole("link", { name: /wishlist\s*4/ })).toHaveAttribute("href", "/wishlist");
    for (const name of ["calendar", "trends", "account settings", "style rules"]) {
      expect(sheet.getByRole("link", { name })).toBeInTheDocument();
    }
    expect(sheet.getByRole("button", { name: "sign out" })).toBeInTheDocument();
    expect(sheet.queryByRole("link", { name: "reports" })).not.toBeInTheDocument();

    const link = sheet.getByRole("link", { name: "calendar" });
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the review pages to an administrator", async () => {
    await show({ isAdmin: true });
    await openMe();
    expect(screen.getByRole("link", { name: "reports" })).toHaveAttribute("href", "/admin/reports");
  });
});

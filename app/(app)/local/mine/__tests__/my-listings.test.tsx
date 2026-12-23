// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MyListingsScreen } from "@/app/local/mine/my-listings-screen";
import { readShelf, toMineQuery } from "@/app/local/mine/shelves";
import type { MyListing } from "@/lib/backend/schemas";

const replace = vi.hoisted(() => vi.fn());
const actions = vi.hoisted(() => ({ showMoreMineAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }), usePathname: () => "/local/mine" }));
vi.mock("@/app/local/actions", () => actions);

beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

const listing = (id: string, change: object = {}) =>
  ({ id, title: `Piece ${id}`, status: "live", ask_cents: 4500, agreed_price_cents: null, sold_for_cents: null, size: "10", suburb: "Norwood", photo_urls: [], ...change }) as unknown as MyListing;

describe("MyListingsScreen", () => {
  it("links each listing to where it is managed, with its state and its real price", () => {
    const listings = [
      listing("a"),
      listing("b", { status: "handover arranged", agreed_price_cents: 4000 }),
      listing("c", { status: "sold", agreed_price_cents: 4000, sold_for_cents: 3800 }),
      listing("d", { status: "withdrawn" })
    ];
    render(<MyListingsScreen result={{ listings, total: 4, next_offset: null }} shelf="all" />);
    expect(screen.getByRole("link", { name: /piece a.*A\$45.*live/ })).toHaveAttribute("href", "/local/a");
    expect(screen.getByRole("link", { name: /piece b.*A\$40 agreed.*held/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /piece c.*sold for A\$38.*sold/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /piece d.*taken down/ })).toBeInTheDocument();
  });

  it("says plainly when a report took a listing down", () => {
    const listings = [listing("a", { status: "withdrawn", removed_after_report: true })];
    render(<MyListingsScreen result={{ listings, total: 1, next_offset: null }} shelf="all" />);
    expect(screen.getByRole("link", { name: /took this down after a report, so it cannot be listed again/ })).toBeInTheDocument();
  });

  it("keeps the page and offers another try when more cannot be loaded", async () => {
    actions.showMoreMineAction.mockResolvedValueOnce({ status: "error", code: "unavailable", message: "Not reached." });
    actions.showMoreMineAction.mockResolvedValueOnce({ status: "success", listings: [listing("b")], nextOffset: null });
    render(<MyListingsScreen result={{ listings: [listing("a")], total: 2, next_offset: 48 }} shelf="held" />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "show more" })));
    expect(screen.getByText("Not reached.")).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "show more" })));
    expect(actions.showMoreMineAction).toHaveBeenLastCalledWith({ status: ["reserved", "handover arranged"], offset: 48 });
    expect(screen.getAllByRole("link", { name: /^piece/ })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "show more" })).not.toBeInTheDocument();
  });

  it("puts the chosen state in the address", async () => {
    render(<MyListingsScreen result={{ listings: [listing("a")], total: 1, next_offset: null }} shelf="all" />);
    await act(async () => fireEvent.click(screen.getByLabelText("taken down")));
    expect(replace).toHaveBeenCalledWith("/local/mine?show=taken+down", { scroll: false });
  });
});

describe("shelves", () => {
  it("shows everything for an address it cannot read", () => {
    expect(readShelf("nonsense")).toBe("all");
    expect(toMineQuery("all")).toEqual({ status: undefined, offset: undefined });
  });
});

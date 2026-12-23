// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NO_FILTERS, nearbyHref, readFilters, toNearbyQuery, widerRadius } from "@/app/local/nearby/filters";
import { groupPins } from "@/app/local/nearby/group-pins";
import { NearbyScreen } from "@/app/local/nearby/nearby-screen";
import type { NearbyResult } from "@/lib/backend/schemas";

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/local/nearby"
}));
vi.mock("next/dynamic", () => ({ default: () => () => <div data-testid="map" /> }));
const showMoreNearbyAction = vi.hoisted(() => vi.fn());
vi.mock("@/app/local/actions", () => ({ updateRadiusAction: vi.fn(), showMoreNearbyAction }));

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

const listing = (id: number, title: string, suburb: string) =>
  ({
    id: `0000000${id}-0000-4000-8000-000000000000`,
    piece_id: null,
    seller_id: "s",
    status: "live",
    ask_cents: 4000,
    title,
    suburb,
    distance_km: 2,
    size: "10",
    condition: "good",
    category: "tops",
    wear_count: 3,
    photo_urls: []
  }) as unknown as NearbyResult["listings"][number];

const result = (overrides: Partial<NearbyResult> = {}): NearbyResult => ({
  listings: [listing(1, "Linen shirt", "Norwood"), listing(2, "Wool coat", "Unley")],
  suburbs: [
    { name: "Norwood", lat: -34.92, lng: 138.63, count: 1 },
    { name: "Unley", lat: -34.95, lng: 138.6, count: 1 }
  ],
  centre: { suburb: "Norwood", lat: -34.92, lng: 138.63 },
  radius_km: 15,
  total: 2,
  next_offset: null,
  ...overrides
});

describe("filters in the address", () => {
  it("comes back the same after being written and read", () => {
    const filters = { radiusKm: 30, suburb: "st peters", sort: "price", category: "shoes", size: "39", maxPriceCents: 4550 } as const;
    const params = Object.fromEntries(new URL(nearbyHref(filters), "https://x.test").searchParams);
    expect(params).toEqual({ radius: "30", suburb: "st peters", sort: "price", category: "shoes", size: "39", max: "45.5" });
    expect(readFilters(params)).toEqual(filters);
  });

  it("leaves the defaults out and drops what it cannot read", () => {
    expect(nearbyHref(NO_FILTERS)).toBe("/local/nearby");
    expect(readFilters({ radius: "7", sort: "cheapest", max: "lots" })).toEqual(NO_FILTERS);
  });

  it("starts from the saved distance, and asks the API for an order it knows", () => {
    expect(toNearbyQuery({ ...NO_FILTERS, sort: "finishes a look" }, 30)).toMatchObject({
      radius_km: 30,
      sort: "closest",
      limit: 200
    });
    expect(widerRadius(20)).toBe(30);
    expect(widerRadius(100)).toBeNull();
  });
});

describe("NearbyScreen", () => {
  it("puts a new distance in the address without scrolling", () => {
    render(<NearbyScreen result={result()} filters={NO_FILTERS} />);
    fireEvent.click(screen.getByLabelText("30 km"));
    expect(replace).toHaveBeenCalledWith("/local/nearby?radius=30", { scroll: false });
  });

  it("applies category, size and price together, and ignores an empty price", () => {
    render(<NearbyScreen result={result()} filters={NO_FILTERS} />);
    fireEvent.click(screen.getByText("+ more filters"));
    const panel = within(screen.getByRole("dialog"));
    fireEvent.change(panel.getByLabelText("category"), { target: { value: "shoes" } });
    fireEvent.change(panel.getByLabelText("size"), { target: { value: " 39 " } });
    fireEvent.click(panel.getByRole("button", { name: "show pieces" }));
    expect(replace).toHaveBeenCalledWith("/local/nearby?category=shoes&size=39", { scroll: false });
  });

  it("asks the server for one suburb, and keeps counting all of them", () => {
    render(<NearbyScreen result={result()} filters={NO_FILTERS} />);
    fireEvent.click(screen.getByRole("button", { name: "unley 1" }));
    expect(replace).toHaveBeenCalledWith("/local/nearby?suburb=unley", { scroll: false });

    cleanup();
    const unley = result({ listings: [listing(2, "Wool coat", "Unley")], total: 1 });
    render(<NearbyScreen result={unley} filters={{ ...NO_FILTERS, suburb: "unley" }} />);
    expect(screen.getByRole("button", { name: "unley 1" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "all 2" }));
    expect(replace).toHaveBeenLastCalledWith("/local/nearby", { scroll: false });
  });

  const more = () => act(async () => fireEvent.click(screen.getByRole("button", { name: "show more" })));

  it("adds the next page without repeating a listing, and remembers it for the way back", async () => {
    const first = result({ total: 3, next_offset: 2 });
    showMoreNearbyAction.mockResolvedValue({
      status: "success",
      listings: [listing(2, "Wool coat", "Unley"), listing(3, "Silk scarf", "Unley")],
      nextOffset: null
    });
    const { unmount } = render(<NearbyScreen result={first} filters={NO_FILTERS} />);
    expect(screen.getByText("showing 2 of 3")).toBeInTheDocument();
    await more();
    expect(showMoreNearbyAction).toHaveBeenCalledWith(expect.objectContaining({ radius_km: 15, offset: 2 }));
    expect(screen.getAllByText("wool coat")).toHaveLength(1);
    expect(screen.getByText("silk scarf")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "show more" })).not.toBeInTheDocument();

    unmount();
    render(<NearbyScreen result={first} filters={NO_FILTERS} />);
    expect(screen.getByText("silk scarf")).toBeInTheDocument();
    cleanup();
    render(<NearbyScreen result={first} filters={{ ...NO_FILTERS, category: "tops" }} />);
    expect(screen.queryByText("silk scarf")).not.toBeInTheDocument();
  });

  it("keeps what is loaded when the next page fails", async () => {
    showMoreNearbyAction.mockResolvedValue({ status: "error", code: "unavailable", message: "Garderobe could not be reached." });
    render(<NearbyScreen result={result({ total: 9, next_offset: 2 })} filters={NO_FILTERS} />);
    await more();
    expect(screen.getByText("Garderobe could not be reached.")).toBeInTheDocument();
    expect(screen.getByText("linen shirt")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "show more" })).toBeEnabled();
  });

  it("says that finishes a look ranks only the closest 200", () => {
    render(<NearbyScreen result={result({ total: 900 })} filters={{ ...NO_FILTERS, sort: "finishes a look" }} />);
    expect(screen.getByText(/ranks the closest 200 pieces/)).toBeInTheDocument();
  });

  it("offers to look further when there are only a few pieces, and stops at the widest", () => {
    render(<NearbyScreen result={result()} filters={NO_FILTERS} />);
    fireEvent.click(screen.getByRole("button", { name: "look within 30 km" }));
    expect(replace).toHaveBeenCalledWith("/local/nearby?radius=30", { scroll: false });
    cleanup();
    render(<NearbyScreen result={result({ radius_km: 100 })} filters={NO_FILTERS} />);
    expect(screen.queryByRole("button", { name: /look within/ })).not.toBeInTheDocument();
  });

  it("offers to clear the filters when nothing matches them", () => {
    const filters = { ...NO_FILTERS, radiusKm: 30, category: "shoes" };
    render(<NearbyScreen result={result({ listings: [], suburbs: [], total: 0 })} filters={filters} />);
    expect(screen.getByText("nothing matches yet")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "clear filters" }));
    expect(replace).toHaveBeenCalledWith("/local/nearby?radius=30", { scroll: false });
  });
});

describe("groupPins", () => {
  const pin = (name: string, x: number, count: number) => ({ name, lat: 0, lng: x, count });
  const project = (it: { lng: number }) => ({ x: it.lng, y: 0 });

  it("joins pills that would overlap to the busiest one, and keeps the count", () => {
    const groups = groupPins([pin("Kent Town", 10, 2), pin("Norwood", 0, 5), pin("Glenelg", 900, 1)], project, null);
    expect(groups.map((group) => [group.lead.name, group.count])).toEqual([
      ["Norwood", 7],
      ["Glenelg", 1]
    ]);
  });

  it("shows the chosen suburb on its own", () => {
    const groups = groupPins([pin("Kent Town", 10, 2), pin("Norwood", 0, 5)], project, "Kent Town");
    expect(groups[0]).toMatchObject({ lead: { name: "Kent Town" }, count: 2 });
  });
});

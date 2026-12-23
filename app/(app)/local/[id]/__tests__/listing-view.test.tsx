// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ListingView } from "@/app/local/[id]/listing-view";
import type { ListingDetail } from "@/lib/backend/schemas";

const push = vi.hoisted(() => vi.fn());
const actions = vi.hoisted(() => ({
  startThreadAction: vi.fn(),
  startOfferAction: vi.fn(),
  withdrawListingAction: vi.fn(),
  reportListingAction: vi.fn()
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));
vi.mock("@/app/local/actions", () => actions);

beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

const listing = {
  id: "l1",
  piece_id: "g1",
  seller_id: "s1",
  status: "live",
  ask_cents: 4500,
  negotiable: true,
  title: "Linen shirt",
  brand: null,
  condition: "good",
  description: "",
  category: "tops",
  size: "10",
  suburb: "Norwood",
  wear_count: null,
  photo_urls: []
};
const seller = { user_id: "s1", local_name: "Maya", suburb: "Norwood", completed_handovers: 3, no_shows: 1, member_since: "2025-02-01" };

function show(change: { listing?: object; [key: string]: unknown } = {}) {
  const detail = {
    seller,
    is_mine: false,
    my_thread_id: null,
    ...change,
    listing: { ...listing, ...change.listing }
  } as unknown as ListingDetail;
  render(<ListingView detail={detail} openThreads={[]} safety={{ ageConfirmed: true, ageDeclined: false, briefSeen: true }} />);
}
const button = (name: string) => screen.queryByRole("button", { name });

describe("ListingView for a buyer", () => {
  it("shows the seller's record, with an offer and a message", () => {
    show();
    expect(screen.getByText("3 handovers · 1 missed · joined 2025")).toBeInTheDocument();
    expect(button("make an offer")).toBeInTheDocument();
    expect(button("message maya")).toBeInTheDocument();
  });

  it("shows an ID check outside any link, and says nothing about a seller without one", () => {
    show({ seller: { ...seller, id_checked_on: "2026-12-01", id_check_mode: "test" } });
    expect(button("ID checked (test)")?.closest("a")).toBeNull();
    expect(button("ID checked (test)")).toBeInTheDocument();
    cleanup();
    show({ seller: { ...seller, id_checked_on: null, id_check_mode: null } });
    expect(screen.queryByText(/ID check/i)).not.toBeInTheDocument();
  });

  it("stays calm when the seller's details are missing", () => {
    show({ seller: null });
    expect(screen.getByText("the seller, norwood")).toBeInTheDocument();
    expect(button("message the seller")).toBeInTheDocument();
  });

  it("offers no offers on a firm price, and nothing at all once it is held for someone else", () => {
    show({ listing: { negotiable: false } });
    expect(button("make an offer")).not.toBeInTheDocument();
    cleanup();
    show({ listing: { status: "reserved" } });
    expect(button("message maya")).not.toBeInTheDocument();
    expect(screen.getByText(/being held for someone else/)).toBeInTheDocument();
  });

  it("never sends an empty offer, and opens the conversation after a real one", async () => {
    actions.startOfferAction.mockResolvedValue({ status: "success", threadId: "t1" });
    show();
    fireEvent.click(button("make an offer")!);
    await act(async () => fireEvent.click(button("send offer")!));
    expect(actions.startOfferAction).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("your offer"), { target: { value: "40" } });
    await act(async () => fireEvent.click(button("send offer")!));
    expect(actions.startOfferAction).toHaveBeenCalledWith({
      listingId: "l1",
      offerCents: 4000,
      message: "",
      idempotencyKey: expect.any(String)
    });
    expect(push).toHaveBeenCalledWith("/local/threads/t1");
  });

  it("keeps a message that could not be sent", async () => {
    actions.startThreadAction.mockResolvedValue({ status: "error", code: "unavailable", message: "Garderobe could not be reached." });
    show();
    fireEvent.click(button("message maya")!);
    fireEvent.change(screen.getByLabelText("message"), { target: { value: "Saturday?" } });
    await act(async () => fireEvent.click(button("send message")!));
    expect(screen.getByText("Garderobe could not be reached.")).toBeInTheDocument();
    expect(screen.getByLabelText("message")).toHaveValue("Saturday?");

    // The same words keep their key, so a lost reply cannot send them twice. New words get a new one.
    await act(async () => fireEvent.click(button("send message")!));
    fireEvent.change(screen.getByLabelText("message"), { target: { value: "Sunday?" } });
    await act(async () => fireEvent.click(button("send message")!));
    const [first, second, third] = actions.startThreadAction.mock.calls.map((call) => call[2]);
    expect(second).toBe(first);
    expect(third).not.toBe(first);
  });
});

describe("ListingView for the owner", () => {
  it("shows how to manage it rather than how to buy it", () => {
    show({ is_mine: true });
    expect(button("take it down")).toBeInTheDocument();
    expect(button("make an offer")).not.toBeInTheDocument();
    expect(button("report this listing")).not.toBeInTheDocument();
  });

  it("can be edited only while it is live", () => {
    const edit = () => screen.queryByRole("link", { name: "edit listing" });
    show({ is_mine: true });
    expect(edit()).toHaveAttribute("href", "/local/edit/l1");
    cleanup();
    show({ is_mine: true, listing: { status: "reserved" } });
    expect(edit()).not.toBeInTheDocument();
    expect(screen.getByText(/its details stay as the buyer saw them/)).toBeInTheDocument();
  });

  it("can list a withdrawn piece again, unless the piece has gone", () => {
    show({ is_mine: true, listing: { status: "withdrawn" } });
    expect(screen.getByRole("link", { name: "list it again" })).toHaveAttribute("href", "/local/list/g1");
    cleanup();
    show({ is_mine: true, listing: { status: "withdrawn", piece_id: null } });
    expect(screen.queryByRole("link", { name: "list it again" })).not.toBeInTheDocument();
  });

  it("says plainly that a report took it down, and does not offer to list it again", () => {
    show({ is_mine: true, removed_after_report: true, listing: { status: "withdrawn" } });
    expect(screen.getByText(/took this listing down after a report/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "list it again" })).not.toBeInTheDocument();
  });
});

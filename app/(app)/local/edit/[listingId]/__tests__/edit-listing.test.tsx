// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EditListingForm } from "@/app/local/edit/[listingId]/edit-listing-form";
import EditListingPage from "@/app/local/edit/[listingId]/page";
import type { Listing } from "@/lib/backend/schemas";

const push = vi.hoisted(() => vi.fn());
const actions = vi.hoisted(() => ({ updateListingAction: vi.fn(), getPriceGuideAction: vi.fn() }));
const getListing = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), unstable_rethrow: () => {} }));
vi.mock("@/app/local/actions", () => actions);
vi.mock("@/lib/backend", () => ({ getListing }));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/domain/profile/service", () => ({ getOrCreateProfile: async () => ({ age_confirmed_at: "2026-01-01", age_declined_at: null }) }));

beforeEach(() => {
  vi.resetAllMocks();
  actions.getPriceGuideAction.mockResolvedValue({ status: "error", code: "unavailable", message: "" });
  actions.updateListingAction.mockResolvedValue({ status: "success" });
});
afterEach(cleanup);

const listing = {
  id: "l1",
  piece_id: "g1",
  status: "live",
  title: "Linen shirt",
  brand: "Bassike",
  ask_cents: 4500,
  condition: "good",
  negotiable: false,
  size: "10",
  description: "Soft.",
  wear_count: 4,
  photo_urls: []
} as unknown as Listing;
const editing = {
  photos: [
    { uri: "u1/a.png", url: "https://x.test/a.png" },
    { uri: "u1/b.png", url: null }
  ],
  show_wear_count: false
};
const form = () =>
  render(
    <EditListingForm listing={listing} editing={editing} safety={{ ageConfirmed: true, ageDeclined: false, briefSeen: true }} />
  );
const save = () => act(async () => fireEvent.click(screen.getByRole("button", { name: "save changes" })));

describe("EditListingForm", () => {
  it("starts from the listing as it is", () => {
    form();
    expect(screen.getByLabelText("name")).toHaveValue("Linen shirt");
    expect(screen.getByLabelText(/^brand/)).toHaveValue("Bassike");
    expect(screen.getByLabelText("your price")).toHaveValue("45");
    expect(screen.getByRole("radio", { name: /good/ })).toBeChecked();
    expect(screen.getByLabelText("price is firm")).toBeChecked();
    expect(screen.getByLabelText("keep it private")).toBeChecked();
    expect(screen.getAllByRole("button", { name: /^photo/ })).toHaveLength(2);
  });

  it("sends only what changed, then opens the listing", async () => {
    form();
    fireEvent.change(screen.getByLabelText("your price"), { target: { value: "40" } });
    fireEvent.change(screen.getByLabelText(/^brand/), { target: { value: " " } });
    fireEvent.click(screen.getByRole("button", { name: "photo 2" }));
    await save();
    expect(actions.updateListingAction).toHaveBeenCalledWith("l1", { ask_cents: 4000, brand: null, photo_uris: ["u1/a.png"] });
    expect(push).toHaveBeenCalledWith("/local/l1");
  });

  it("sends nothing when nothing changed", async () => {
    form();
    await save();
    expect(actions.updateListingAction).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith("/local/l1");
  });

  it("keeps the changes and says why when the piece was held in the meantime", async () => {
    actions.updateListingAction.mockResolvedValue({ status: "error", code: "conflict", message: "This piece is being held." });
    form();
    fireEvent.change(screen.getByLabelText("your price"), { target: { value: "40" } });
    await save();
    expect(screen.getByText("This piece is being held.")).toBeInTheDocument();
    expect(screen.getByLabelText("your price")).toHaveValue("40");
    expect(push).not.toHaveBeenCalled();
  });

  it("needs a name", async () => {
    form();
    fireEvent.change(screen.getByLabelText("name"), { target: { value: "" } });
    await save();
    expect(screen.getByText("Give the piece a name.")).toBeInTheDocument();
    expect(actions.updateListingAction).not.toHaveBeenCalled();
  });
});

describe("EditListingPage", () => {
  const open = async (detail: object) => {
    getListing.mockResolvedValue(detail);
    render(await EditListingPage({ params: Promise.resolve({ listingId: "l1" }) }));
  };

  it("explains why a held piece cannot be edited", async () => {
    await open({ listing: { ...listing, status: "reserved" }, editing });
    expect(screen.getByRole("heading", { name: "this piece is being held" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "save changes" })).not.toBeInTheDocument();
  });

  it("is closed to anybody but the seller", async () => {
    await open({ listing, editing: null });
    expect(screen.getByText("that listing is not yours to edit")).toBeInTheDocument();
  });
});

// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ListingForm, type ListingFormProps } from "@/app/local/list/[garmentId]/listing-form";

const push = vi.hoisted(() => vi.fn());
const actions = vi.hoisted(() => ({
  createListingAction: vi.fn(),
  getPriceGuideAction: vi.fn(),
  confirmAgeAction: vi.fn(async () => {}),
  declineAgeAction: vi.fn(async () => {}),
  markSafetyBriefSeenAction: vi.fn(async () => {})
}));
const uploads = vi.hoisted(() => ({ uploadListingPhoto: vi.fn(), copyWardrobePhoto: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/app/local/actions", () => actions);
vi.mock("@/app/local/list/[garmentId]/photo-upload", async (original) => ({ ...(await original<object>()), ...uploads }));

const guide = {
  basis: "sold",
  low_cents: 3000,
  high_cents: 5000,
  sample_size: 8,
  ask_position: "within",
  reasons: [],
  paid_cents: 12000,
  wear_count: 4,
  cost_per_wear_cents: 3000
};

const props: ListingFormProps = {
  piece: { id: "g1", name: "linen shirt", size: "10", wearCount: 4 },
  suburb: "Norwood",
  photos: [{ path: "u1/cut.png", url: "https://x.test/cut.png", needsCopy: false }],
  safety: { ageConfirmed: true, ageDeclined: false, briefSeen: true }
};

beforeEach(() => {
  vi.resetAllMocks();
  actions.getPriceGuideAction.mockResolvedValue({ status: "success", guide });
  actions.createListingAction.mockResolvedValue({ status: "success", listingId: "l1" });
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const submit = () => act(async () => fireEvent.click(screen.getByRole("button", { name: "put it up for sale" })));
const price = (value: string) => fireEvent.change(screen.getByLabelText("your price"), { target: { value } });
const condition = () => fireEvent.click(screen.getByRole("radio", { name: /like new/ }));
const addFile = (file: File) => act(async () => fireEvent.change(screen.getByLabelText("add photos"), { target: { files: [file] } }));
const photo = new File(["x"], "worn.jpg", { type: "image/jpeg" });

describe("ListingForm", () => {
  it.each(["", "   ", "lots"])("never submits a price of %j", async (value) => {
    render(<ListingForm {...props} />);
    condition();
    price(value);
    await submit();
    expect(actions.createListingAction).not.toHaveBeenCalled();
    expect(screen.getByText("Enter your price in dollars, such as 45 or 45.50.")).toBeInTheDocument();
  });

  it("asks for a condition", async () => {
    render(<ListingForm {...props} />);
    price("45");
    await submit();
    expect(actions.createListingAction).not.toHaveBeenCalled();
    expect(screen.getByText("Choose the condition that fits best.")).toBeInTheDocument();
  });

  it("lists the piece with its own photos, then opens the listing", async () => {
    render(<ListingForm {...props} />);
    condition();
    price("45.50");
    await submit();
    expect(actions.createListingAction).toHaveBeenCalledWith({
      garment_id: "g1",
      ask_cents: 4550,
      condition: "like new",
      negotiable: true,
      description: "",
      size: "10",
      show_wear_count: true,
      photo_uris: ["u1/cut.png"]
    });
    expect(push).toHaveBeenCalledWith("/local/l1");
  });

  it("keeps everything typed when the API refuses", async () => {
    actions.createListingAction.mockResolvedValue({ status: "error", code: "conflict", message: "This piece is already listed." });
    render(<ListingForm {...props} />);
    condition();
    price("45");
    fireEvent.change(screen.getByLabelText("description"), { target: { value: "A soft one." } });
    await submit();
    expect(screen.getByText("This piece is already listed.")).toBeInTheDocument();
    expect(screen.getByLabelText("description")).toHaveValue("A soft one.");
    expect(screen.getByLabelText("your price")).toHaveValue("45");
  });

  it("asks for age on arrival, over the form, and leaves for the piece when it is closed", () => {
    render(<ListingForm {...props} safety={{ ageConfirmed: false, ageDeclined: false, briefSeen: false }} />);
    expect(screen.getByText("confirm you're 18 or over")).toBeInTheDocument();
    expect(screen.getByLabelText("your price")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /dismiss/i }));
    expect(push).toHaveBeenCalledWith("/wardrobe/g1");
  });
});

describe("photos", () => {
  it("needs at least one", async () => {
    render(<ListingForm {...props} photos={[]} />);
    condition();
    price("45");
    await submit();
    expect(screen.getByText(/choose at least one photo/i)).toBeInTheDocument();
    expect(actions.createListingAction).not.toHaveBeenCalled();
  });

  it("refuses a file that is not a photo", async () => {
    render(<ListingForm {...props} />);
    await addFile(new File(["x"], "notes.pdf", { type: "application/pdf" }));
    expect(screen.getByText(/notes.pdf is not a photo/)).toBeInTheDocument();
    expect(uploads.uploadListingPhoto).not.toHaveBeenCalled();
  });

  it("keeps a failed photo on the form, and lists it after another try", async () => {
    uploads.uploadListingPhoto.mockRejectedValueOnce(new Error("offline")).mockResolvedValue("u1/local-listing/g1/new.jpg");
    render(<ListingForm {...props} />);
    condition();
    price("45");
    await addFile(photo);
    expect(await screen.findByText("not added")).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "try photo 2 again" })));
    await submit();
    expect(actions.createListingAction.mock.calls[0][0].photo_uris).toEqual(["u1/cut.png", "u1/local-listing/g1/new.jpg"]);
  });

  it("can be reached by keyboard", () => {
    render(<ListingForm {...props} />);
    const input = screen.getByLabelText("add photos");
    input.focus();
    expect(input).toHaveFocus();
  });
});

describe("the live price guide", () => {
  it("waits for a pause in the typing, then asks once", async () => {
    vi.useFakeTimers();
    render(<ListingForm {...props} />);
    await act(() => vi.advanceTimersByTimeAsync(10));
    actions.getPriceGuideAction.mockClear();
    for (const value of ["4", "45", "450"]) {
      price(value);
      await act(() => vi.advanceTimersByTimeAsync(100));
    }
    expect(actions.getPriceGuideAction).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(actions.getPriceGuideAction).toHaveBeenCalledOnce();
    expect(actions.getPriceGuideAction).toHaveBeenCalledWith({ garment_id: "g1", condition: undefined, ask_cents: 45000 });
  });

  it("offers another try when it fails, and the piece can still be listed", async () => {
    actions.getPriceGuideAction.mockResolvedValue({ status: "error", code: "unavailable", message: "no" });
    render(<ListingForm {...props} />);
    expect(await screen.findByText(/price guide could not be reached/i)).toBeInTheDocument();
    condition();
    price("45");
    await submit();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/local/l1"));
  });
});

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AccountDataSection, YouSection } from "@/app/account/you-section";
import { getCloseAccountBlockersAction } from "@/app/account/close-account-actions";
import { updateLocalPrivacyAction } from "@/app/account/profile-actions";

vi.mock("@/app/account/actions", () => ({
  searchSuburbsAction: vi.fn(async () => ({ status: "success", suburbs: [] }))
}));
vi.mock("@/app/account/profile-actions", () => ({
  updateProfileAction: vi.fn(async (state: unknown) => state),
  updateSizesAction: vi.fn(async (state: unknown) => state),
  updateLocalPrivacyAction: vi.fn(async () => ({ status: "success", message: "Saved." }))
}));
vi.mock("@/app/account/photos-actions", () => ({
  deleteAllUserPhotosAction: vi.fn(async (state: unknown) => state)
}));
vi.mock("@/app/account/close-account-actions", () => ({
  closeUserAccountAction: vi.fn(async (state: unknown) => state),
  getCloseAccountBlockersAction: vi.fn(async () => ({ liveListingCount: 2, openThreadCount: 0 }))
}));
vi.mock("@/app/account/export-actions", () => ({
  requestDataExportAction: vi.fn(async (state: unknown) => state),
  checkDataExportReadyAction: vi.fn(async () => ({ status: "idle" }))
}));

const profile = {
  local_name: "esther",
  suburb: "norwood",
  suburb_lat: -34.92,
  suburb_lng: 138.63,
  tops_size: "10",
  tops_size_system: "AU",
  bottoms_size: null,
  bottoms_size_system: "AU",
  shoes_size: null,
  shoes_size_system: "AU",
  height_cm: null,
  one_size_either_way: false,
  show_suburb: true,
  show_wear_count: false
};

afterEach(cleanup);
beforeEach(() => vi.clearAllMocks());

describe("what you share", () => {
  it("saves both choices as soon as one switch is pressed", async () => {
    render(<YouSection profile={profile as never} />);
    fireEvent.click(screen.getByRole("switch", { name: "show how often a piece was worn" }));

    await waitFor(() => expect(updateLocalPrivacyAction).toHaveBeenCalledTimes(1));
    const sent = vi.mocked(updateLocalPrivacyAction).mock.calls[0][1];
    expect(Object.fromEntries(sent)).toEqual({ show_suburb: "on", show_wear_count: "on" });
    expect(screen.queryByRole("button", { name: /save privacy/i })).not.toBeInTheDocument();
  });

  it("puts the switch back when the choice could not be saved", async () => {
    vi.mocked(updateLocalPrivacyAction).mockResolvedValueOnce({ status: "error", message: "No." });
    render(<YouSection profile={profile as never} />);
    const toggle = screen.getByRole("switch", { name: "show your suburb" });
    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-checked", "false");
    await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "true"));
  });
});

describe("the suburb field", () => {
  it("says when the saved suburb has no location", () => {
    render(<YouSection profile={{ ...profile, suburb: "narnia", suburb_lat: null } as never} />);
    expect(screen.getByText(/Local selling cannot place narnia yet/)).toBeInTheDocument();
  });
});

describe("closing the account", () => {
  it("checks for live listings before it opens the dialog", async () => {
    render(<AccountDataSection garmentCount={3} />);
    fireEvent.click(screen.getByRole("button", { name: "close the account" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(getCloseAccountBlockersAction).toHaveBeenCalledTimes(1);
  });

  it("stays usable when that check fails", async () => {
    vi.mocked(getCloseAccountBlockersAction).mockRejectedValueOnce(new Error("down"));
    render(<AccountDataSection garmentCount={3} />);
    fireEvent.click(screen.getByRole("button", { name: "close the account" }));
    expect(await screen.findByRole("button", { name: "close the account" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { completeOnboardingAction, updateSuburbAction } from "@/app/account/profile-actions";
import { saveSuburbAction } from "@/app/local/actions";
import NearbyPage from "@/app/local/nearby/page";
import { searchNearbyListings, setMySuburb } from "@/lib/backend";
import { OnboardingFlow } from "../onboarding-flow";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/app/account/actions", () => ({ searchSuburbsAction: async () => ({ status: "success", suburbs: [] }) }));
vi.mock("@/app/account/profile-actions", () => ({ completeOnboardingAction: vi.fn(), updateSuburbAction: vi.fn() }));
vi.mock("@/app/local/nearby/nearby-screen", () => ({ NearbyScreen: () => null }));
vi.mock("@/lib/domain/profile/service", () => ({ getOrCreateProfile: async () => ({ radius_km: 30 }) }));
vi.mock("@/lib/backend", () => ({
  searchNearbyListings: vi.fn(),
  searchSuburbs: async () => [{ name: "Norwood", postcode: "5067", lat: -34.92, lng: 138.63 }],
  setMySuburb: vi.fn()
}));

const button = (name: string) => screen.getByRole("button", { name });

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("the suburb step", () => {
  const show = () => render(<OnboardingFlow hasGarments suburb={null} topsSize={null} />);

  it("stays put with the reason until the suburb is saved", async () => {
    vi.mocked(updateSuburbAction).mockResolvedValueOnce({ status: "error", message: "Not that one yet." });
    vi.mocked(updateSuburbAction).mockResolvedValueOnce({ status: "success", message: null });
    show();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "narnia" } });
    fireEvent.click(button("continue"));
    expect(await screen.findByText("Not that one yet.")).toBeInTheDocument();
    expect(updateSuburbAction).toHaveBeenCalledWith("narnia");
    fireEvent.click(button("continue"));
    expect(await screen.findByText("you're set up")).toBeInTheDocument();
  });

  it("can be skipped, and still finishes", async () => {
    vi.mocked(completeOnboardingAction).mockResolvedValue({ status: "success", message: null });
    show();
    fireEvent.click(button("skip for now"));
    fireEvent.click(button("go to my wardrobe"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/wardrobe"));
    expect(updateSuburbAction).not.toHaveBeenCalled();
  });
});

describe("nearby, for someone who skipped the suburb", () => {
  it("asks for it, then saves the choice through the Python API", async () => {
    vi.mocked(searchNearbyListings).mockResolvedValue({ centre: null, listings: [] } as never);
    render(await NearbyPage({ searchParams: Promise.resolve({}) }));
    fireEvent.click(await screen.findByRole("button", { name: "norwood 5067" }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(setMySuburb).toHaveBeenCalledWith("Norwood");
  });

  it("passes on the API's reason when it refuses", async () => {
    const { BackendError } = await import("@/lib/backend/errors");
    vi.mocked(setMySuburb).mockRejectedValue(new BackendError("invalid", "Not that one yet."));
    expect(await saveSuburbAction("narnia")).toEqual({ status: "error", code: "invalid", message: "Not that one yet." });
  });
});

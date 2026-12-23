// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OutfitPlanner } from "@/components/outfit-planner";
import { TodayOutfitCard } from "@/components/today-outfit-card";
import type { GeneratedOutfit } from "@/lib/domain/outfits";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

const actions = vi.hoisted(() => ({ generate: vi.fn(), suggest: vi.fn(), fetchWeather: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/app/outfits/actions", () => ({ generateOutfitAction: actions.generate, saveOutfitAction: vi.fn() }));
vi.mock("@/app/wardrobe/today-actions", () => ({
  suggestTodayOutfitWithWeatherAction: actions.suggest,
  saveTodayOutfitAction: vi.fn()
}));
vi.mock("@/components/outfits/weather-client", () => ({
  fetchWeather: actions.fetchWeather,
  fetchWeatherForDates: vi.fn(async () => ({})),
  locatePerson: vi.fn(async () => ({ latitude: "-34.9", longitude: "138.6" }))
}));

const DRESS = "11111111-1111-4111-8111-111111111111";
const SKIRT = "22222222-2222-4222-8222-222222222222";
const SHOES = "33333333-3333-4333-8333-333333333333";

const garment = (id: string, category: string, title: string) =>
  ({ id, category, title, subcategory: null, availability: "wearable", preview_url: null, wear_count: 0 }) as unknown as GarmentListItem;
const wardrobe = [garment(DRESS, "dresses", "Shirt dress"), garment(SKIRT, "bottoms", "Bias skirt"), garment(SHOES, "shoes", "Black heels")];

const look = (overrides: Partial<GeneratedOutfit> = {}): GeneratedOutfit => ({
  garments: [
    { id: DRESS, category: "dresses", title: "Shirt dress", role: "dress", preview_url: null },
    { id: SHOES, category: "shoes", title: "Black heels", role: "shoes", preview_url: null }
  ],
  firedRules: [],
  insights: [],
  explanation: null,
  ...overrides
});

afterEach(cleanup);
beforeEach(() => vi.clearAllMocks());

function renderPlanner(chosenPieces: string) {
  render(
    <OutfitPlanner
      todayIso="2026-12-23"
      defaultWeatherProvider="open-meteo"
      wardrobeItems={wardrobe}
      lookbookEntries={[]}
      savedOutfits={[]}
      preferredLocation={null}
      chosenPieces={chosenPieces}
    />
  );
}

describe("planning around chosen pieces", () => {
  it("names the pieces, warns about a clash, and sends what is left", async () => {
    actions.generate.mockResolvedValue({ outfit: look({ built_around: [DRESS], missing: [] }) });
    renderPlanner(`${DRESS},${SKIRT}`);

    const panel = within(await screen.findByRole("dialog"));
    expect(panel.getByText("built around")).toBeInTheDocument();
    expect(panel.getByText("shirt dress")).toBeInTheDocument();
    expect(panel.getByText(/bias skirt cannot be worn with your shirt dress/)).toBeInTheDocument();

    fireEvent.click(panel.getByRole("button", { name: "remove bias skirt" }));
    expect(panel.queryByText(/cannot be worn/)).toBeNull();
    fireEvent.click(panel.getByRole("button", { name: "put a look together" }));

    expect(await screen.findByText("Built around your shirt dress.")).toBeInTheDocument();
    expect(actions.generate).toHaveBeenCalledWith(
      expect.objectContaining({ mode: "plan", must_include_garment_ids: [DRESS] })
    );

    // Trying another look keeps the piece, because the panel still shows it.
    fireEvent.click(screen.getByRole("button", { name: "try another" }));
    expect(within(await screen.findByRole("dialog")).getByText("shirt dress")).toBeInTheDocument();
  });

  it("shows why no look could be made", async () => {
    actions.generate.mockResolvedValue({ error: "Your wardrobe has no full look for this day yet. It still needs a top." });
    renderPlanner(SKIRT);
    const panel = within(await screen.findByRole("dialog"));
    fireEvent.click(panel.getByRole("button", { name: "put a look together" }));
    expect(await panel.findByRole("alert")).toHaveTextContent("It still needs a top.");
  });
});

describe("TodayOutfitCard", () => {
  it("shows a look without shoes, and says that it needs them", () => {
    render(<TodayOutfitCard outfit={look({ garments: look().garments.slice(0, 1), missing: ["shoes"] })} />);
    expect(screen.getByText("shirt dress")).toBeInTheDocument();
    expect(screen.getByText("This look still needs a pair of shoes.")).toBeInTheDocument();
  });

  it("says what is missing when nothing covers the look", () => {
    render(<TodayOutfitCard outfit={look({ garments: look().garments.slice(1) })} />);
    expect(screen.getByText(/still needs a dress, or a top and a bottom/)).toBeInTheDocument();
  });

  it("asks for a look by the kind of weather that rules use, not by its label", async () => {
    actions.fetchWeather.mockResolvedValue({ profile: "mild_clear", profile_label: "Mild and clear", location_label: "Adelaide" });
    actions.suggest.mockResolvedValue({ outfit: look() });
    render(<TodayOutfitCard outfit={look()} />);
    fireEvent.click(screen.getByRole("button", { name: /match the weather/ }));
    await waitFor(() => expect(actions.suggest).toHaveBeenCalledWith("mild_clear"));
  });
});

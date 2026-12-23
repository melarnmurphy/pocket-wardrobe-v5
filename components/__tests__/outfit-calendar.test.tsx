// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { planOutfitForDateAction, unplanOutfitAction } from "@/app/calendar/actions";
import { OutfitCalendar } from "@/components/outfit-calendar";

vi.mock("@/app/calendar/actions", () => ({
  planOutfitForDateAction: vi.fn(async () => ({ status: "success" })),
  unplanOutfitAction: vi.fn(async () => ({ status: "success" }))
}));

const outfit = (id: string, title: string, planned_for: string | null) => ({
  id,
  title,
  planned_for,
  items: [{ id: `${id}-1`, garment: { title: "linen shirt", category: "shirt", preview_url: null } }]
});
const wears = new Map([["2026-08-20", [{ garmentId: "g1", title: "navy trousers", category: "trousers", previewUrl: null }]]]);

function renderCalendar(outfits: ReturnType<typeof outfit>[]) {
  render(<OutfitCalendar outfits={outfits as never} todayKey="2026-08-22" wearsByDate={wears as never} />);
}

afterEach(cleanup);
beforeEach(() => vi.clearAllMocks());

describe("OutfitCalendar", () => {
  it("counts what was worn in the month, and opens on today", () => {
    renderCalendar([]);
    expect(screen.getByRole("heading", { level: 1, name: "august 2026" })).toBeInTheDocument();
    expect(screen.getByText("1 day recorded · 1 piece worn")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "saturday 22 august, today" })).toHaveAttribute("aria-pressed", "true");
  });

  it("shows what was worn on the chosen day", () => {
    renderCalendar([]);
    fireEvent.click(screen.getByRole("button", { name: "thursday 20 august, 1 piece worn" }));
    expect(screen.getByRole("heading", { name: "what you wore" })).toBeInTheDocument();
    expect(screen.getByText("navy trousers")).toBeInTheDocument();
  });

  it("plans a saved outfit for the chosen day", async () => {
    renderCalendar([outfit("o1", "gallery opening", null)]);
    fireEvent.click(screen.getByRole("button", { name: "tuesday 25 august" }));
    fireEvent.click(screen.getByRole("button", { name: /gallery opening/ }));
    await waitFor(() => expect(planOutfitForDateAction).toHaveBeenCalledWith("o1", "2026-08-25"));
  });

  it("removes a plan", async () => {
    renderCalendar([outfit("o1", "gallery opening", "2026-08-25")]);
    fireEvent.click(screen.getByRole("button", { name: "tuesday 25 august, outfit planned" }));
    fireEvent.click(screen.getByRole("button", { name: "remove from this day" }));
    await waitFor(() => expect(unplanOutfitAction).toHaveBeenCalledWith("o1"));
  });

  it("moves across the end of a year", () => {
    renderCalendar([]);
    for (let month = 0; month < 5; month += 1) fireEvent.click(screen.getByRole("button", { name: "next month" }));
    expect(screen.getByRole("heading", { level: 1, name: "january 2027" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "previous month" }));
    expect(screen.getByRole("heading", { level: 1, name: "december 2026" })).toBeInTheDocument();
  });
});

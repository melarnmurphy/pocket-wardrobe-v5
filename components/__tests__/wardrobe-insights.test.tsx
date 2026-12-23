// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { WardrobeInsights } from "@/components/wardrobe-insights";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

afterEach(cleanup);

const garment = (extra: Partial<GarmentListItem> = {}) =>
  ({
    id: "g1",
    title: "linen shirt",
    category: "tops",
    wear_count: 0,
    cost_per_wear: null,
    purchase_price: null,
    purchase_currency: null,
    preview_url: null,
    ...extra
  }) as GarmentListItem;

describe("WardrobeInsights", () => {
  it("lets the pieces fill the row when nothing has a price", () => {
    const { container } = render(<WardrobeInsights garments={[garment()]} />);
    expect(screen.getByText("linen shirt")).toBeInTheDocument();
    expect(container.querySelector('[class~="md:col-span-12"]')).not.toBeNull();
    expect(container.querySelector('[class~="md:col-span-5"]')).toBeNull();
  });

  it("puts what was paid beside the pieces when there is a price", () => {
    const { container } = render(
      <WardrobeInsights garments={[garment({ purchase_price: 80, purchase_currency: "AUD" })]} />
    );
    expect(screen.getByText("paid for the pieces with a price")).toBeInTheDocument();
    expect(container.querySelector('[class~="md:col-span-7"]')).not.toBeNull();
  });
});

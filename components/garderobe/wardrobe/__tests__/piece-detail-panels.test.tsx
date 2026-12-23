// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  FieldPickerControl,
  WearHistorySection,
  type GarmentFieldSnapshot
} from "@/components/garderobe/wardrobe/piece-detail-panels";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() })
}));

const baseSnapshot: GarmentFieldSnapshot = {
  garment_id: "99999999-9999-9999-9999-999999999999",
  title: "Navy jumper",
  brand: "Uniqlo",
  category: "tops",
  subcategory: null,
  material: "wool",
  size: "M",
  fit: null,
  formality_level: null,
  purchase_currency: "AUD",
  purchase_price: 89,
  purchase_date: null,
  retailer: null,
  primary_colour_family: "blue",
  seasonality: ["winter"]
};

describe("FieldPickerControl", () => {
  it("submits the whole garment snapshot with just the chosen field overridden", async () => {
    const updateAction = vi.fn(async (state: unknown, _formData: FormData) => state as never);

    render(
      <FieldPickerControl
        label="fabric"
        field="material"
        value="wool"
        options={["wool", "cotton", "linen"]}
        snapshot={baseSnapshot}
        updateAction={updateAction}
      />
    );

    fireEvent.click(screen.getByText("wool"));
    fireEvent.click(await screen.findByText("cotton"));

    await waitFor(() => expect(updateAction).toHaveBeenCalled());
    const [, formData] = updateAction.mock.calls[0] as [unknown, FormData];
    expect(formData.get("garment_id")).toBe(baseSnapshot.garment_id);
    expect(formData.get("material")).toBe("cotton");
    // Untouched fields must round-trip unchanged, since updateGarmentAction
    // replaces the whole row rather than patching one field.
    expect(formData.get("category")).toBe("tops");
    expect(formData.get("brand")).toBe("Uniqlo");
    expect(formData.getAll("seasonality")).toEqual(["winter"]);
  });
});

describe("WearHistorySection", () => {
  it("lists the newest wear first, whatever order the wears arrive in", () => {
    const wear = (id: string, worn_at: string) => ({ id, worn_at, occasion: null });
    render(
      <WearHistorySection
        wearEvents={[
          wear("a", "2026-06-02T02:00:00Z"),
          wear("b", "2026-12-01T02:00:00Z"),
          wear("c", "2026-09-10T02:00:00+09:30")
        ]}
        updateAction={vi.fn()}
        deleteAction={vi.fn()}
      />
    );
    const dates = screen.getAllByRole("button", { name: /correct the wear on/ }).map((button) => button.getAttribute("aria-label"));
    expect(dates.map((label) => label?.replace("correct the wear on ", ""))).toEqual([
      expect.stringContaining("Dec"),
      expect.stringContaining("Sep"),
      expect.stringContaining("Jun")
    ]);
  });
});

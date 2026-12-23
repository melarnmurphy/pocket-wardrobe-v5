// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answering, sentTo } from "@/components/wardrobe/__tests__/helpers";
import type { GarmentSummary } from "@/lib/domain/wardrobe/service";
import { MergePicker } from "../merge-picker";

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

afterEach(cleanup);
beforeEach(() => vi.clearAllMocks());

const grey = { id: "grey", title: "grey jumper", category: "tops" } as GarmentSummary;

function renderPicker(targets: GarmentSummary[], merge = answering({ garmentId: "grey" })) {
  const load = vi.fn(async () => ({ status: "success" as const, data: targets }));
  render(<MergePicker sourceGarmentId="navy" sourceTitle="navy jumper" loadTargetsAction={load} mergeAction={merge} />);
  expect(load).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "merge with another piece" }));
  return merge;
}

describe("MergePicker", () => {
  it("merges into the chosen piece after a question, and then opens that piece", async () => {
    const merge = renderPicker([grey]);
    fireEvent.click(await screen.findByText("grey jumper"));
    expect(merge).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "merge" }));

    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/wardrobe/grey"));
    expect(Object.fromEntries(sentTo(merge))).toEqual({ source_garment_id: "navy", target_garment_id: "grey" });
  });

  it("says when there is nothing to merge into", async () => {
    renderPicker([]);
    expect(await screen.findByText(/no other pieces/)).toBeInTheDocument();
  });

  it("shows why a merge failed", async () => {
    renderPicker([grey], answering({ status: "error", message: "That piece is listed." }));
    fireEvent.click(await screen.findByText("grey jumper"));
    fireEvent.click(await screen.findByRole("button", { name: "merge" }));
    expect(await screen.findByText("That piece is listed.")).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
  });
});

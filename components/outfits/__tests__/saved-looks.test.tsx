// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { deleteOutfitAction } from "@/app/outfits/actions";
import { SavedLooks } from "@/components/outfits/saved-looks";
import type { OutfitWithItems } from "@/lib/domain/outfits";

vi.mock("@/app/outfits/actions", () => ({ deleteOutfitAction: vi.fn() }));
const remove = vi.mocked(deleteOutfitAction);

afterEach(cleanup);
beforeEach(() => vi.clearAllMocks());

const look = { id: "look-1", title: "gallery night", items: [], explanation_json: null } as unknown as OutfitWithItems;

async function confirmDelete() {
  fireEvent.click(screen.getByRole("button", { name: "delete gallery night" }));
  expect(remove).not.toHaveBeenCalled();
  const question = await screen.findByRole("dialog", { name: "delete gallery night?" });
  fireEvent.click(within(question).getByRole("button", { name: "delete" }));
}

it("deletes a look only after a question", async () => {
  remove.mockResolvedValue({ status: "success", message: null } as never);
  render(<SavedLooks outfits={[look]} />);
  await confirmDelete();
  await waitFor(() => expect(screen.queryByRole("heading", { name: "gallery night" })).not.toBeInTheDocument());
});

it("keeps a look that was not deleted", async () => {
  remove.mockResolvedValue({ status: "error", message: "Not deleted." } as never);
  render(<SavedLooks outfits={[look]} />);
  await confirmDelete();
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(screen.getByRole("heading", { name: "gallery night" })).toBeInTheDocument();
});

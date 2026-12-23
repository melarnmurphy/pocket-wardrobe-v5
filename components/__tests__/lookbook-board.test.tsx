// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LookbookBoard } from "@/components/lookbook-board";

let search = "";
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(search) }));

const entry = {
  id: "e1",
  title: "ivory tailoring",
  description: "soft shoulders",
  source_type: "manual",
  source_url: null,
  image_path: null,
  preview_url: null,
  aesthetic_tags: ["minimal"],
  occasion_tags: [],
  items: []
};
const garments = [
  { id: "g1", title: "linen blazer", brand: "Bassike", category: "blazer" },
  { id: "g2", title: "denim skirt", brand: null, category: "skirt" }
];
const succeed = () => vi.fn(async (state: unknown, data: FormData) => (void data, { status: "success" as const, message: "Done." }));

function renderBoard(entries = [entry]) {
  const createEntryAction = succeed();
  const entryActions = {
    updateEntryAction: succeed(),
    deleteEntryAction: succeed(),
    createItemAction: succeed(),
    updateItemAction: succeed(),
    deleteItemAction: succeed()
  };
  render(
    <LookbookBoard
      entries={entries as never}
      garments={garments as never}
      createEntryAction={createEntryAction as never}
      entryActions={entryActions as never}
    />
  );
  return { createEntryAction, entryActions };
}

afterEach(cleanup);
beforeEach(() => {
  search = "";
  window.history.replaceState(null, "", "/lookbook");
});

describe("LookbookBoard", () => {
  it("puts the open reference in the address, so it can be linked to", () => {
    renderBoard();
    fireEvent.click(screen.getByRole("button", { name: /ivory tailoring/ }));
    expect(window.location.search).toBe("?entry=e1");
  });

  it("offers one way to start when the lookbook is empty", () => {
    renderBoard([]);
    fireEvent.click(screen.getByRole("button", { name: "save a reference" }));
    expect(window.location.search).toBe("?create=1");
  });

  it("saves a reference from the panel, then closes it", async () => {
    search = "create=1";
    window.history.replaceState(null, "", "/lookbook?create=1");
    const { createEntryAction } = renderBoard();
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/^title/), { target: { value: "red shoes" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "save it" }));
    await waitFor(() => expect(createEntryAction).toHaveBeenCalled());
    expect(createEntryAction.mock.calls[0][1].get("title")).toBe("red shoes");
    await waitFor(() => expect(window.location.search).toBe(""));
  });

  it("links the piece that was pressed", async () => {
    search = "entry=e1";
    const { entryActions } = renderBoard();
    fireEvent.click(screen.getByRole("button", { name: "link a piece you own" }));
    fireEvent.change(screen.getByLabelText(/find it in your wardrobe/), { target: { value: "bassike" } });
    expect(screen.queryByRole("button", { name: /denim skirt/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /linen blazer/ }));

    await waitFor(() => expect(entryActions.createItemAction).toHaveBeenCalled());
    const sent = entryActions.createItemAction.mock.calls[0][1];
    expect(sent.get("garment_id")).toBe("g1");
    expect(sent.get("lookbook_entry_id")).toBe("e1");
  });
});

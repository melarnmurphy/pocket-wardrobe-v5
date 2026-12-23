// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { globalSearchAction, push } = vi.hoisted(() => ({ globalSearchAction: vi.fn(), push: vi.fn() }));
vi.mock("@/app/search-actions", () => ({ globalSearchAction }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { CommandPalette } from "@/components/command-palette";

const type = async (value: string) => {
  fireEvent.change(screen.getByRole("searchbox"), { target: { value } });
  await act(() => vi.advanceTimersByTimeAsync(250));
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("CommandPalette", () => {
  it("opens from its button, searches and goes to the result", async () => {
    globalSearchAction.mockResolvedValue([{ kind: "piece", id: "1", title: "linen shirt", href: "/wardrobe/1" }]);
    render(<CommandPalette />);
    fireEvent.click(screen.getByRole("button", { name: "search" }));
    expect(screen.getByRole("searchbox")).toHaveFocus();

    await type("linen");
    fireEvent.click(screen.getByRole("button", { name: /linen shirt/ }));
    expect(push).toHaveBeenCalledWith("/wardrobe/1");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("says when nothing matches, and when the search failed", async () => {
    globalSearchAction.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("offline"));
    render(<CommandPalette />);
    fireEvent.click(screen.getByRole("button", { name: "search" }));
    await type("velvet");
    expect(screen.getByRole("status")).toHaveTextContent("Nothing matches.");
    await type("velvet cape");
    expect(screen.getByRole("status")).toHaveTextContent("did not finish");
  });

  it("answers the shortcut from one button only", () => {
    render(
      <>
        <CommandPalette shortcut />
        <CommandPalette />
      </>
    );
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
  });
});

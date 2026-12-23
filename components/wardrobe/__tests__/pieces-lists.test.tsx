// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ArchivedPieces } from "@/components/wardrobe/archived-pieces";
import { LetGoControl } from "@/components/wardrobe/let-go-control";
import { LetGoList } from "@/components/wardrobe/let-go-list";
import { showAppToast } from "@/lib/ui/app-toast";
import { answering, COAT_ID, makePiece, sentTo } from "./helpers";

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/ui/app-toast", () => ({ showAppToast: vi.fn() }));

afterEach(cleanup);
beforeEach(() => vi.clearAllMocks());

describe("LetGoList", () => {
  it("links each piece to a local listing", () => {
    render(<LetGoList garments={[makePiece()]} />);
    expect(screen.getByRole("link", { name: "sell camel coat locally" })).toHaveAttribute(
      "href",
      `/local/list/${COAT_ID}`
    );
  });

  it("says what was paid, and only calls an estimate an estimate", () => {
    const { rerender } = render(<LetGoList garments={[makePiece({ purchase_price: 180, purchase_currency: "AUD" })]} />);
    expect(screen.getByText("you paid A$180")).toBeInTheDocument();

    rerender(<LetGoList garments={[makePiece({ purchase_price: 180, let_go_estimate_cents: 6000 })]} />);
    expect(screen.getByText("could sell for about A$60")).toBeInTheDocument();
    expect(screen.queryByText(/you paid/)).not.toBeInTheDocument();
  });
});

describe("ArchivedPieces", () => {
  const archived = makePiece({ archived_at: "2026-05-01T02:00:00Z", archive_reason: "damaged", wear_count: 1 });

  it("restores a piece and refreshes the list", async () => {
    const restore = vi.fn(async () => {});
    render(<ArchivedPieces garments={[archived]} restoreAction={restore} />);
    expect(screen.getByText("damaged · 1 wear · 1 May 2026")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "restore camel coat" }));

    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
    expect(restore).toHaveBeenCalledWith(COAT_ID);
  });

  it("says so when a piece is not restored", async () => {
    render(<ArchivedPieces garments={[archived]} restoreAction={vi.fn(async () => Promise.reject(new Error("no")))} />);
    fireEvent.click(screen.getByRole("button", { name: "restore camel coat" }));

    await waitFor(() => expect(showAppToast).toHaveBeenCalledWith(expect.objectContaining({ tone: "error" })));
    expect(router.refresh).not.toHaveBeenCalled();
  });
});

describe("LetGoControl", () => {
  it("sends the chosen reason", async () => {
    const add = answering({});
    render(<LetGoControl garmentId={COAT_ID} reason={null} addAction={add} removeAction={answering({})} />);
    const [first] = screen.getAllByRole("button");
    fireEvent.click(first);
    await waitFor(() => expect(add).toHaveBeenCalled());
    expect(sentTo(add).get("reason")).toBe(first.textContent);
  });
});

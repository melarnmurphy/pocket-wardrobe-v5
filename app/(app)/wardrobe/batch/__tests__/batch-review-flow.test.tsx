// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acceptDraftAction, saveImportedOutfitAction } from "@/app/wardrobe/review/actions";
import type { PendingDraft } from "@/lib/domain/ingestion/service";
import BatchReviewFlow from "../batch-review-flow";

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/app/wardrobe/review/actions", () => ({
  acceptDraftAction: vi.fn(),
  saveImportedOutfitAction: vi.fn()
}));

const accept = vi.mocked(acceptDraftAction);
const saveLook = vi.mocked(saveImportedOutfitAction);

const makeDraft = (id: string, payload: Partial<PendingDraft["payload"]> = {}) =>
  ({
    id,
    sourceId: "source-1",
    created_at: "2026-05-01T00:00:00Z",
    preview_url: null,
    payload: { title: id, tag: id, category: "coat", colour: "red", style: "", confidence: 0.95, source_type: "direct_upload", ...payload }
  }) as PendingDraft;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
beforeEach(() => {
  vi.clearAllMocks();
  accept.mockImplementation(async (input) => ({
    status: "success",
    garmentId: `garment-${typeof input === "string" ? input : input.draftId}`
  }));
  saveLook.mockResolvedValue({ status: "success", outfitId: "look", firedRuleCount: 0 });
});

describe("BatchReviewFlow", () => {
  it("goes on to checking when reading finishes, even if it started with nothing", () => {
    const { rerender } = render(<BatchReviewFlow drafts={[]} batchId="b" processing doneCount={0} totalCount={2} />);
    expect(screen.getByRole("heading", { name: "reading your photos" })).toBeInTheDocument();

    rerender(<BatchReviewFlow drafts={[makeDraft("coat"), makeDraft("shirt")]} batchId="b" />);
    expect(screen.getByRole("heading", { name: "we found 2 pieces" })).toBeInTheDocument();
  });

  it("refreshes the page when another photo has been read", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ done_count: 1, status: "running" })));
    render(<BatchReviewFlow drafts={[]} batchId="b" processing doneCount={0} totalCount={2} />);

    await vi.advanceTimersByTimeAsync(3000);
    expect(router.refresh).toHaveBeenCalled();
  });

  it("carries on from the piece that failed, and saves the look with all of them", async () => {
    const fromLook = { source_type: "outfit_decomposition" };
    accept
      .mockResolvedValueOnce({ status: "success", garmentId: "garment-coat" })
      .mockResolvedValueOnce({ status: "error", message: "The shirt was not added." });
    render(<BatchReviewFlow drafts={[makeDraft("coat", fromLook), makeDraft("shirt", fromLook)]} batchId="b" />);

    fireEvent.click(screen.getByRole("button", { name: "add 2 pieces" }));
    expect(await screen.findByText("The shirt was not added.")).toBeInTheDocument();
    expect(saveLook).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "add 2 pieces" }));
    expect(await screen.findByRole("heading", { name: "all 2 are in your wardrobe" })).toBeInTheDocument();
    expect(accept).toHaveBeenCalledTimes(3);
    expect(saveLook).toHaveBeenCalledWith(
      expect.objectContaining({ garmentIds: ["garment-coat", "garment-shirt"], sourceId: "source-1" })
    );
  });

  it("asks about an uncertain colour and adds the corrected one", async () => {
    render(<BatchReviewFlow drafts={[makeDraft("coat", { field_confidence: { colour: 0.4 } })]} batchId="b" />);

    fireEvent.click(screen.getByRole("button", { name: "check 1 piece" }));
    expect(screen.getByRole("heading", { name: "what colour is it?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "pink" }));
    fireEvent.click(screen.getByRole("button", { name: "add to my wardrobe" }));

    await waitFor(() => expect(accept).toHaveBeenCalledWith(expect.objectContaining({ draftId: "coat", colour: "pink" })));
  });

  it("lets a photo that failed be sent again without reloading the page", async () => {
    const send = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ ok: true }));
    vi.stubGlobal("fetch", send);
    render(
      <BatchReviewFlow
        drafts={[makeDraft("coat")]}
        batchId="b"
        failedItems={[{ id: "photo-1", file_name: "blur.jpg", error_message: null, preview_url: null }]}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "try again" }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(JSON.parse(send.mock.calls[0][1].body as string)).toEqual({ itemId: "photo-1", action: "retry" });
  });
});

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acceptDraftAction, rejectDraftAction } from "@/app/wardrobe/review/actions";
import type { PendingDraft } from "@/lib/domain/ingestion/service";
import DraftReviewList from "../draft-review-list";

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/app/wardrobe/review/actions", () => ({
  acceptDraftAction: vi.fn(),
  rejectDraftAction: vi.fn(),
  resolveReceiptMatchAction: vi.fn()
}));

const makeDraft = (id: string, payload: Partial<PendingDraft["payload"]> = {}) =>
  ({
    id,
    sourceId: id,
    created_at: "2026-05-01T00:00:00Z",
    preview_url: null,
    preview_kind: "document",
    payload: { title: id, tag: id, category: "coat", colour: "red", style: "", confidence: 0.9, source_type: "receipt", ...payload }
  }) as PendingDraft;

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(acceptDraftAction).mockResolvedValue({ status: "success", garmentId: "garment" });
  vi.mocked(rejectDraftAction).mockResolvedValue({ status: "success" });
});

describe("DraftReviewList", () => {
  it("asks about a doubtful fabric, and shows the field once it is answered", () => {
    render(<DraftReviewList drafts={[makeDraft("coat", { material: "Wool", field_confidence: { material: 0.4 } })]} />);
    expect(screen.queryByLabelText("fabric")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "wool?" }));
    expect(screen.getByLabelText("fabric")).toHaveValue("Wool");
  });

  it("sends the corrected details, and goes to the wardrobe after the last piece", async () => {
    render(<DraftReviewList drafts={[makeDraft("coat"), makeDraft("shirt")]} />);
    fireEvent.change(screen.getAllByLabelText("name")[0], { target: { value: "winter coat" } });
    fireEvent.click(screen.getAllByRole("button", { name: "add this piece" })[0]);

    await waitFor(() => expect(screen.getAllByRole("button", { name: "add this piece" })).toHaveLength(1));
    expect(acceptDraftAction).toHaveBeenCalledWith(expect.objectContaining({ draftId: "coat", title: "winter coat" }));
    expect(router.push).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "leave it out" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/wardrobe"));
  });

  it("keeps a piece that was not added, with the reason", async () => {
    vi.mocked(acceptDraftAction).mockResolvedValue({ status: "error", message: "Add a category." });
    render(<DraftReviewList drafts={[makeDraft("coat")]} />);
    fireEvent.click(screen.getByRole("button", { name: "add this piece" }));
    expect(await screen.findByText("Add a category.")).toBeInTheDocument();
  });
});

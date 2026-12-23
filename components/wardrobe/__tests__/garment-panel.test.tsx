// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GarmentPanel } from "@/components/wardrobe/garment-panel";
import { answering, COAT_ID, makeDetail, makePiece, sentTo } from "./helpers";

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

afterEach(cleanup);
beforeEach(() => vi.clearAllMocks());

function renderPanel({
  garment = makePiece(),
  loadDetail = vi.fn(async () => ({ status: "success" as const, data: makeDetail() })),
  remove = answering({}),
  archive = answering({}),
  logWear = answering({}),
  update = answering({})
}: Partial<{
  garment: ReturnType<typeof makePiece>;
  loadDetail: Parameters<typeof GarmentPanel>[0]["loadDetail"];
  remove: ReturnType<typeof answering>;
  archive: ReturnType<typeof answering>;
  logWear: ReturnType<typeof answering>;
  update: ReturnType<typeof answering>;
}> = {}) {
  const onClose = vi.fn();
  const other = answering({});
  render(
    <GarmentPanel
      garment={garment}
      onClose={onClose}
      loadDetail={loadDetail}
      actions={{
        addImage: other,
        setMainImage: other,
        add3dFile: other,
        toggleFavourite: other,
        remove,
        archive,
        logWear,
        update
      }}
    />
  );
  return { onClose };
}

describe("GarmentPanel", () => {
  it("opens at once with what the grid knows, before the rest has loaded", () => {
    renderPanel({ loadDetail: () => new Promise(() => {}), garment: makePiece({ brand: "Uniqlo", wear_count: 4 }) });

    expect(screen.getByRole("dialog", { name: "camel coat" })).toBeInTheDocument();
    expect(screen.getByLabelText("brand")).toHaveValue("Uniqlo");
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "log it" })).toBeEnabled();
  });

  it("offers another try when the rest does not load, and keeps the panel open", async () => {
    const loadDetail = vi
      .fn()
      .mockResolvedValueOnce({ status: "error", message: "The rest did not load." })
      .mockResolvedValueOnce({
        status: "success",
        data: makeDetail({
          recent_wear_events: [{ id: "wear-1", worn_at: "2026-05-01T02:00:00Z", occasion: "gallery opening", notes: null }]
        })
      });
    const { onClose } = renderPanel({ loadDetail });

    expect(await screen.findByText("The rest did not load.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "try again" }));

    expect(await screen.findByText("gallery opening")).toBeInTheDocument();
    expect(screen.queryByText("The rest did not load.")).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes when the piece has left the wardrobe", async () => {
    const { onClose } = renderPanel({ loadDetail: async () => ({ status: "success", data: null }) });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("adds one wear unless another number is typed", async () => {
    const logWear = answering({});
    renderPanel({ logWear, garment: makePiece({ wear_count: 12 }) });

    fireEvent.click(screen.getByRole("button", { name: "log it" }));

    await waitFor(() => expect(logWear).toHaveBeenCalled());
    expect(Object.fromEntries(sentTo(logWear))).toMatchObject({
      garment_id: COAT_ID,
      entry_mode: "quick",
      wears_to_add: "1"
    });
  });

  it("sends every field of the piece when one is edited", async () => {
    const update = answering({});
    renderPanel({ update, garment: makePiece({ brand: "Uniqlo", purchase_price: 89, seasonality: ["winter"] }) });

    fireEvent.change(screen.getByLabelText("size"), { target: { value: "M" } });
    fireEvent.click(screen.getByRole("button", { name: "save changes" }));

    await waitFor(() => expect(update).toHaveBeenCalled());
    const sent = sentTo(update);
    expect(sent.get("size")).toBe("M");
    expect(sent.get("brand")).toBe("Uniqlo");
    expect(sent.get("purchase_price")).toBe("89");
    expect(sent.getAll("seasonality")).toEqual(["winter"]);
  });

  it("asks before deleting, and offers to archive a piece that a saved look uses", async () => {
    const remove = answering({ status: "blocked", blocked: { activeOutfitCount: 2, activeListingId: null } });
    const archive = answering({});
    const { onClose } = renderPanel({ remove, archive });

    fireEvent.click(await screen.findByRole("button", { name: "delete this piece" }));
    expect(remove).not.toHaveBeenCalled();
    const question = await screen.findByRole("dialog", { name: "delete camel coat?" });
    fireEvent.click(within(question).getByRole("button", { name: "delete" }));

    fireEvent.click(await screen.findByRole("button", { name: /archive/ }));
    await waitFor(() => expect(archive).toHaveBeenCalled());
    expect(sentTo(archive).get("garment_id")).toBe(COAT_ID);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});

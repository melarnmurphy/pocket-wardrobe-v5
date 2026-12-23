// @vitest-environment jsdom
import { useSyncExternalStore } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WardrobeShop } from "@/components/wardrobe-shop";
import { wardrobeActionState, type WardrobeActionState } from "@/lib/domain/wardrobe/action-state";
import type { GarmentDetail, GarmentListItem } from "@/lib/domain/wardrobe/service";
import { garmentRow } from "@/lib/domain/wardrobe/__tests__/helpers/fake-supabase";

/**
 * The address as Next.js reports it to useSearchParams. A test decides when each report
 * arrives, because in the browser it trails the native history call.
 */
let reported = new URLSearchParams();
const listeners = new Set<() => void>();
const report = (query: string) =>
  act(() => {
    reported = new URLSearchParams(query);
    listeners.forEach((listener) => listener());
  });

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () =>
    useSyncExternalStore(
      (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      () => reported
    )
}));

const COAT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SHIRT = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const listItem = (id: string, title: string, category: string) =>
  ({ ...garmentRow({ id, user_id: "user-1", title, category }), preview_url: null }) as unknown as GarmentListItem;
const garments = [listItem(COAT, "Camel coat", "coat"), listItem(SHIRT, "Linen shirt", "shirt")];

const noop = async (): Promise<WardrobeActionState> => wardrobeActionState;
const loadDetail = vi.fn();
const loadDeleted = vi.fn();

function renderShop(overrides: Partial<Parameters<typeof WardrobeShop>[0]> = {}) {
  return render(
    <WardrobeShop
      garments={garments}
      canUseFeatureLabels={false}
      createGarmentAction={noop}
      createPhotoDraftAction={noop}
      createProductUrlDraftAction={noop}
      createReceiptDraftAction={noop}
      addGarment3dAssetAction={noop}
      addGarmentImageAction={noop}
      deleteGarmentAction={noop}
      setGarmentFeatureImageAction={noop}
      toggleGarmentFavouriteAction={noop}
      logWearAction={noop}
      updateGarmentAction={noop}
      loadGarmentDetailAction={loadDetail}
      loadRecentlyDeletedAction={loadDeleted}
      collections={[]}
      restoreGarmentAction={noop}
      bulkDeleteGarmentsAction={noop}
      createCollectionAction={noop}
      renameCollectionAction={noop}
      deleteCollectionAction={noop}
      archiveGarmentAction={noop}
      {...overrides}
    />
  );
}

const search = () => screen.getByLabelText("search pieces") as HTMLInputElement;
const type = (value: string) => fireEvent.change(search(), { target: { value } });
const addressBar = () => window.location.pathname + window.location.search;

beforeEach(() => {
  vi.clearAllMocks();
  reported = new URLSearchParams();
  window.history.replaceState(null, "", "/wardrobe");
});
afterEach(cleanup);

describe("the wardrobe address", () => {
  it("follows the filters without a server navigation", () => {
    renderShop();
    type("linen");

    expect(addressBar()).toBe("/wardrobe?q=linen");
    expect(router.replace).not.toHaveBeenCalled();
    expect(screen.queryByText("camel coat")).not.toBeInTheDocument();
  });

  it("restores the view from a link or a reload", () => {
    reported = new URLSearchParams("q=coat");
    window.history.replaceState(null, "", "/wardrobe?q=coat");
    renderShop();

    expect(search().value).toBe("coat");
    expect(screen.getByText("camel coat")).toBeInTheDocument();
    expect(screen.queryByText("linen shirt")).not.toBeInTheDocument();
  });

  it("keeps newer typing when an older address is reported late", () => {
    renderShop();
    type("li");
    type("linen");

    report("q=li");
    expect(search().value).toBe("linen");
    report("q=linen");
    expect(search().value).toBe("linen");
    expect(addressBar()).toBe("/wardrobe?q=linen");
  });

  it("follows links, and back to an address it wrote earlier", () => {
    renderShop();
    type("linen");
    report("q=linen");

    window.history.pushState(null, "", "/wardrobe?type=coat");
    report("type=coat");
    expect(search().value).toBe("");
    expect(screen.queryByText("linen shirt")).not.toBeInTheDocument();

    window.history.replaceState(null, "", "/wardrobe?q=linen");
    report("q=linen");
    expect(search().value).toBe("linen");
    expect(screen.getByText("linen shirt")).toBeInTheDocument();
  });

  it("closes the composer before it moves to the review page", async () => {
    reported = new URLSearchParams("create=1&source=photo");
    window.history.replaceState(null, "", "/wardrobe?create=1&source=photo");
    const addressAtPush: string[] = [];
    router.push.mockImplementation(() => addressAtPush.push(addressBar()));
    const { container } = renderShop({
      createPhotoDraftAction: async () => ({
        status: "success",
        message: null,
        nextPath: "/wardrobe/review"
      })
    });

    await act(async () => fireEvent.submit(container.querySelector("form:has(input[type=file])")!));

    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/wardrobe/review"));
    expect(addressAtPush).toEqual(["/wardrobe"]);
  });
});

describe("loading on demand", () => {
  it("loads recently deleted pieces only when the sheet is opened", async () => {
    loadDeleted.mockResolvedValue({
      status: "success",
      data: [{ id: COAT, title: "old scarf", category: "scarf" }]
    });
    renderShop();
    expect(loadDeleted).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "recently deleted" }));
    expect(await screen.findByText("old scarf")).toBeInTheDocument();
  });

  it("loads a piece's detail when it is opened by a link", async () => {
    reported = new URLSearchParams(`garment=${SHIRT}`);
    window.history.replaceState(null, "", `/wardrobe?garment=${SHIRT}`);
    loadDetail.mockResolvedValue({
      status: "success",
      data: {
        ...garments[1],
        extraction_metadata_json: {},
        images: [],
        three_d_assets: [],
        recent_wear_events: [
          { id: "wear-1", garment_id: SHIRT, worn_at: "2026-12-01T00:00:00Z", occasion: "gallery opening" }
        ]
      } as GarmentDetail
    });
    renderShop();

    expect(await screen.findByText("gallery opening")).toBeInTheDocument();
    expect(loadDetail).toHaveBeenCalledTimes(1);
    expect(loadDetail).toHaveBeenCalledWith(SHIRT);
  });
});

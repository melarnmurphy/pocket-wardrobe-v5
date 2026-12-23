import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase, garmentRow } from "./helpers/fake-supabase";

const USER = "11111111-1111-4111-8111-111111111111";
const OTHER_USER = "99999999-9999-4999-8999-999999999999";
const SOURCE = "22222222-2222-4222-8222-222222222222";
const TARGET = "33333333-3333-4333-8333-333333333333";
const COVER = "44444444-4444-4444-8444-444444444444";
const CUTOUT = "55555555-5555-4555-8555-555555555555";

let fake: ReturnType<typeof createFakeSupabase>;

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => fake.client) }));
vi.mock("@/lib/auth", () => ({ getRequiredUser: vi.fn(async () => ({ id: USER })) }));

const garment = (id: string) => fake.tables.garments.find((row) => row.id === id)!;

function image(id: string, garmentId: string, imageType: string, path: string) {
  return {
    id,
    garment_id: garmentId,
    image_type: imageType,
    storage_path: path,
    width: null,
    height: null,
    created_at: "2026-01-01T00:00:00Z"
  };
}

function setUp(options: {
  garments?: Array<Record<string, unknown>>;
  wears?: Array<Record<string, unknown>>;
  listings?: Array<Record<string, unknown>>;
  failWhen?: Parameters<typeof createFakeSupabase>[0]["failWhen"];
}) {
  fake = createFakeSupabase({
    tables: {
      garments: options.garments ?? [
        garmentRow({ id: SOURCE, user_id: USER }),
        garmentRow({ id: TARGET, user_id: USER })
      ],
      wear_events: options.wears ?? [
        { id: "wear-1", garment_id: SOURCE, user_id: USER },
        { id: "wear-2", garment_id: SOURCE, user_id: USER },
        { id: "wear-3", garment_id: TARGET, user_id: USER }
      ],
      local_listings: options.listings ?? [],
      outfit_items: [],
      garment_colours: [
        { id: "66666666-6666-4666-8666-666666666666", garment_id: SOURCE, colour_id: SOURCE, dominance: 1, is_primary: true, created_at: "2026-01-01" }
      ]
    },
    failWhen: options.failWhen
  });
}

const listing = (id: string, status: string) => ({ id, piece_id: SOURCE, seller_id: USER, status });
const wearsOf = (id: string) =>
  fake.tables.wear_events.filter((row) => row.garment_id === id).map((row) => row.id);

beforeEach(() => {
  vi.resetModules();
  setUp({});
});

describe("updateGarment", () => {
  it("changes only the fields supplied", async () => {
    setUp({
      garments: [
        garmentRow({
          id: SOURCE,
          user_id: USER,
          wardrobe_status: "packed",
          seasonality: ["winter"],
          extraction_metadata_json: { preferred_feature_image_id: COVER }
        })
      ]
    });
    const before = structuredClone(garment(SOURCE));
    const { updateGarment } = await import("@/lib/domain/wardrobe/service");

    await updateGarment(SOURCE, { category: "blazer", title: "Black blazer" });

    expect(garment(SOURCE)).toEqual({ ...before, title: "Black blazer" });
    expect(fake.selects.some((select) => select.table === "garment_colours")).toBe(false);
  });

  it("adds supplied metadata to what is already stored", async () => {
    setUp({
      garments: [
        garmentRow({
          id: SOURCE,
          user_id: USER,
          extraction_metadata_json: { preferred_feature_image_id: COVER }
        })
      ]
    });
    const { updateGarment } = await import("@/lib/domain/wardrobe/service");

    await updateGarment(SOURCE, { category: "blazer", extraction_metadata_json: { category_descriptors: ["cropped"] } });

    expect(garment(SOURCE).extraction_metadata_json).toEqual({
      preferred_feature_image_id: COVER,
      category_descriptors: ["cropped"]
    });
  });
});

describe("garment image buckets", () => {
  it("signs saved crops from the cutouts bucket and other images from originals", async () => {
    const crop = `${USER}/draft-crops/source/draft.jpg`;
    const original = `${USER}/${TARGET}/1-coat.jpg`;
    setUp({
      garments: [
        garmentRow({ id: SOURCE, user_id: USER, garment_images: [image(CUTOUT, SOURCE, "cropped", crop)] }),
        garmentRow({ id: TARGET, user_id: USER, garment_images: [image(COVER, TARGET, "original", original)] })
      ]
    });
    const { listWardrobeGarments, getGarmentById } = await import("@/lib/domain/wardrobe/service");

    const [first, second] = await listWardrobeGarments();
    expect(first.preview_url).toContain(`/garment-cutouts/${crop}`);
    expect(second.preview_url).toContain(`/garment-originals/${original}`);

    const detail = await getGarmentById(SOURCE);
    expect(detail?.preview_url).toContain(`/garment-cutouts/${crop}`);
  });

  it("shows the chosen cover photo in the list", async () => {
    const original = `${USER}/${SOURCE}/1-cover.jpg`;
    setUp({
      garments: [
        garmentRow({
          id: SOURCE,
          user_id: USER,
          extraction_metadata_json: { preferred_feature_image_id: COVER },
          garment_images: [
            image(CUTOUT, SOURCE, "cutout", `${USER}/pipeline-cutouts/1.png`),
            image(COVER, SOURCE, "original", original)
          ]
        })
      ]
    });
    const { listWardrobeGarments } = await import("@/lib/domain/wardrobe/service");

    const [listed] = await listWardrobeGarments();
    expect(listed.preview_url).toContain(original);
  });
});

describe("listWardrobeGarments", () => {
  it("leaves wear events, 3D assets and full metadata out of the query", async () => {
    const { listWardrobeGarments } = await import("@/lib/domain/wardrobe/service");
    await listWardrobeGarments();

    const { columns } = fake.selects.find((select) => select.table === "garments")!;
    expect(columns).not.toMatch(/wear_events|garment_3d_assets|extraction_metadata_json(?!->>)/);
  });
});

describe("mergeGarments", () => {
  it("moves the wear history and hides the source", async () => {
    const { mergeGarments } = await import("@/lib/domain/wardrobe/service");
    await mergeGarments(SOURCE, TARGET);

    expect(wearsOf(TARGET)).toEqual(["wear-1", "wear-2", "wear-3"]);
    expect(garment(SOURCE)).toMatchObject({ merged_into_id: TARGET, deleted_at: expect.any(String) });
  });

  it("refuses to merge a piece into itself", async () => {
    const { mergeGarments } = await import("@/lib/domain/wardrobe/service");

    await expect(mergeGarments(SOURCE, SOURCE)).rejects.toThrow(/different piece/i);
    expect(garment(SOURCE).deleted_at).toBeNull();
  });

  it.each([
    ["source", OTHER_USER, USER],
    ["target", USER, OTHER_USER]
  ])("refuses when the %s belongs to someone else", async (_label, sourceOwner, targetOwner) => {
    setUp({
      garments: [
        garmentRow({ id: SOURCE, user_id: sourceOwner }),
        garmentRow({ id: TARGET, user_id: targetOwner })
      ]
    });
    const { mergeGarments } = await import("@/lib/domain/wardrobe/service");

    await expect(mergeGarments(SOURCE, TARGET)).rejects.toThrow();
    expect(wearsOf(SOURCE)).toEqual(["wear-1", "wear-2"]);
    expect(garment(SOURCE).deleted_at).toBeNull();
  });

  it("puts the wear history back when the source cannot be hidden", async () => {
    setUp({
      failWhen: ({ table, operation }) =>
        table === "garments" && operation === "update" ? "write failed" : null
    });
    const { mergeGarments } = await import("@/lib/domain/wardrobe/service");

    await expect(mergeGarments(SOURCE, TARGET)).rejects.toThrow("write failed");
    expect(wearsOf(SOURCE)).toEqual(["wear-1", "wear-2"]);
    expect(wearsOf(TARGET)).toEqual(["wear-3"]);
    expect(garment(SOURCE).deleted_at).toBeNull();
  });
});

describe("pieces with an active local listing", () => {
  it.each(["live", "reserved", "handover arranged"])(
    "refuses to archive or merge while a listing is %s",
    async (status) => {
      setUp({ listings: [listing("listing-1", status)] });
      const { archiveGarment, mergeGarments } = await import("@/lib/domain/wardrobe/service");

      await expect(archiveGarment(SOURCE)).rejects.toThrow(/listed for sale/i);
      await expect(mergeGarments(SOURCE, TARGET)).rejects.toThrow(/listed for sale/i);
      expect(garment(SOURCE)).toMatchObject({ archived_at: null, deleted_at: null });
      expect(wearsOf(SOURCE)).toHaveLength(2);
    }
  );

  it("allows archiving once every listing has ended", async () => {
    setUp({ listings: [listing("listing-1", "withdrawn"), listing("listing-2", "sold")] });
    const { archiveGarment } = await import("@/lib/domain/wardrobe/service");

    await archiveGarment(SOURCE, "sold");
    expect(garment(SOURCE)).toMatchObject({ archived_at: expect.any(String), archive_reason: "sold" });
  });

  it("reports a blocker when two active listings match", async () => {
    setUp({ listings: [listing("listing-1", "live"), listing("listing-2", "reserved")] });
    const { getGarmentUsageBlockers } = await import("@/lib/domain/wardrobe/service");

    await expect(getGarmentUsageBlockers(SOURCE)).resolves.toMatchObject({ activeListingId: "listing-1" });
  });
});

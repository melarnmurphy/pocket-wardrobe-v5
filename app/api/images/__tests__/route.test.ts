import { NextRequest } from "next/server";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/images/route";

const download = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ storage: { from: (bucket: string) => ({ download: (path: string) => download(bucket, path) }) } })
}));

const PHOTO = "garment-originals/u1/g1/coat.jpg";
const get = (photo = PHOTO, width = "256", headers = {}) =>
  GET(new NextRequest(`http://garderobe.test/api/images?${new URLSearchParams({ photo, w: width })}`, { headers }));

const canvas = (width = 900, height = 600) =>
  sharp({ create: { width, height, channels: 4, background: { r: 200, g: 40, b: 40, alpha: 0 } } });
const found = (bytes: Buffer) => download.mockResolvedValue({ data: new Blob([new Uint8Array(bytes)]), error: null });
const bytesOf = async (response: Response) => Buffer.from(await response.arrayBuffer());

beforeEach(async () => {
  vi.clearAllMocks();
  found(await canvas().jpeg().toBuffer());
});

describe("GET /api/images", () => {
  it("resizes the photo and lets only the person's own browser keep it", async () => {
    const response = await get();
    expect(download).toHaveBeenCalledWith("garment-originals", "u1/g1/coat.jpg");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, max-age=86400");
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(await sharp(await bytesOf(response)).metadata()).toMatchObject({ width: 256, height: 171 });
  });

  it("answers with no body when the browser already holds the photo", async () => {
    const etag = (await get()).headers.get("etag")!;
    const again = await get(PHOTO, "256", { "if-none-match": `W/${etag}` });
    expect(again.status).toBe(304);
    expect(again.headers.get("cache-control")).toBe("private, max-age=86400");
    expect((await get(PHOTO, "384", { "if-none-match": etag })).status).toBe(200);
  });

  it("refuses another person's photo, even to a browser that names a copy", async () => {
    const etag = (await get()).headers.get("etag")!;
    // Storage gives this answer when its policies hide the file.
    download.mockResolvedValue({ data: null, error: { message: "Object not found" } });
    const response = await get(PHOTO, "256", { "if-none-match": etag });
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe("");
  });

  it.each([
    [PHOTO, "255"],
    [PHOTO, "5000"],
    [PHOTO, ""],
    ["garment-3d-assets/u1/coat.glb", "256"],
    ["garment-originals/u1/../../secret", "256"]
  ])("does no work for %s at width %j", async (photo, width) => {
    expect((await get(photo, width)).status).toBe(400);
    expect(download).not.toHaveBeenCalled();
  });

  it("turns the photo the right way up and leaves its location behind", async () => {
    const taken = await canvas()
      .jpeg()
      .withExif({ IFD0: { Make: "Phone" }, IFD3: { GPSLatitudeRef: "S", GPSLatitude: "34/1 55/1 0/1" } })
      .withMetadata({ orientation: 6 })
      .toBuffer();
    expect((await sharp(taken).metadata()).exif).toBeDefined();
    found(taken);

    const copy = await sharp(await bytesOf(await get())).metadata();
    expect(copy.exif).toBeUndefined();
    expect(copy.xmp).toBeUndefined();
    expect(copy.height).toBeGreaterThan(copy.width!);
  });

  it("keeps a cut-out's clear ground", async () => {
    found(await canvas().png().toBuffer());
    const { data, info } = await sharp(await bytesOf(await get())).raw().toBuffer({ resolveWithObject: true });
    expect(info.channels).toBe(4);
    expect(data[3]).toBe(0);
  });

  it("never enlarges a small photo", async () => {
    found(await canvas(90, 60).png().toBuffer());
    expect((await sharp(await bytesOf(await get())).metadata()).width).toBe(90);
  });

  it("refuses a file that is not a photo, is over 20MB or has too many pixels", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    found(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' width='9' height='9'/>"));
    expect((await get()).status).toBe(404);
    found(Buffer.alloc(20 * 1024 * 1024 + 1));
    expect((await get()).status).toBe(404);
    found(await sharp({ create: { width: 9000, height: 8000, channels: 3, background: "red" } }).png().toBuffer());
    expect((await get()).status).toBe(404);
  });
});

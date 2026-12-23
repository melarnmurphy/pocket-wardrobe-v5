// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isPhoto, MAX_FORM_FILE_BYTES, preparePhoto, redrawPhoto } from "@/lib/ui/photo";

const MB = 1024 * 1024;
const close = vi.fn();
const context = { fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: "", imageSmoothingQuality: "low" };
const decode = vi.fn();
let drawn: Array<{ width: number; height: number; type: string; quality: number }>;
let sizeOf: (draw: (typeof drawn)[number]) => number;

const photo = (name = "IMG_1.jpeg", type = "image/jpeg") => new File(["location"], name, { type });

beforeEach(() => {
  vi.clearAllMocks();
  drawn = [];
  sizeOf = () => 1 * MB;
  decode.mockResolvedValue({ width: 4000, height: 3000, close });
  vi.stubGlobal("createImageBitmap", decode);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (this: HTMLCanvasElement, done, type, quality) {
    const draw = { width: this.width, height: this.height, type: type as string, quality: quality as number };
    drawn.push(draw);
    done(new Blob([new Uint8Array(sizeOf(draw))], { type }));
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("preparePhoto", () => {
  it.each([
    ["piece", 2400],
    ["receipt", 3600],
    ["lookbook", 2000],
    ["scan", 1600],
    ["avatar", 2000]
  ] as const)("fits a %s photo to %i along its longest edge", async (use, edge) => {
    const result = await preparePhoto(photo(), use);
    expect(result).toMatchObject({ status: "ready", width: edge, height: edge * 0.75 });
  });

  it("turns the photo the right way up, and sends a new file under the same name", async () => {
    const original = photo("coat.HEIC", "image/heic");
    const result = await preparePhoto(original, "piece");
    expect(decode).toHaveBeenCalledWith(original, { imageOrientation: "from-image" });
    if (result.status !== "ready") throw new Error("expected a photo");
    expect(result.file).toMatchObject({ name: "coat.jpg", type: "image/jpeg", size: 1 * MB });
    expect(close).toHaveBeenCalledOnce();
  });

  it("never enlarges a small photo", async () => {
    decode.mockResolvedValue({ width: 600, height: 800, close });
    expect(await preparePhoto(photo(), "piece")).toMatchObject({ width: 600, height: 800 });
  });

  it.each(["image/png", "image/webp"])("keeps the clear ground of a cut-out in %s", async (type) => {
    await preparePhoto(photo("cut", type), "piece");
    expect(drawn[0].type).toBe(type);
    expect(context.fillRect).not.toHaveBeenCalled();
  });

  it("puts white, not black, behind a receipt that had a clear ground", async () => {
    await preparePhoto(photo("r.png", "image/png"), "receipt");
    expect(drawn[0].type).toBe("image/jpeg");
    expect(context.fillStyle).toBe("#fff");
    expect(context.fillRect).toHaveBeenCalled();
  });

  it("gives up quality before detail when a photo is still too large", async () => {
    sizeOf = ({ quality }) => (quality > 0.8 ? 5 * MB : 3 * MB);
    expect(await preparePhoto(photo(), "receipt")).toMatchObject({ status: "ready", width: 3600 });
    expect(drawn).toHaveLength(2);
  });

  it("makes a large PNG smaller, because it has no quality to give up", async () => {
    sizeOf = ({ width }) => (width > 2000 ? 5 * MB : 3 * MB);
    expect(await preparePhoto(photo("cut.png", "image/png"), "piece")).toMatchObject({ status: "ready", width: 1800 });
    expect(drawn).toHaveLength(2);
  });

  it("refuses only what stays over the limit after every try", async () => {
    sizeOf = () => MAX_FORM_FILE_BYTES + 1;
    expect(await preparePhoto(photo(), "piece")).toMatchObject({ status: "failed", message: expect.stringContaining("still over 4MB") });
    expect(drawn).toHaveLength(5);
  });

  it.each([
    ["IMG_2.HEIC", "", "Save or export the photo as a JPEG"],
    ["broken.jpg", "image/jpeg", "Choose a JPEG, PNG or WEBP instead"]
  ])("says what to do when %s cannot be opened", async (name, type, advice) => {
    decode.mockRejectedValue(new Error("InvalidStateError"));
    expect(await preparePhoto(photo(name, type), "piece")).toMatchObject({
      status: "failed",
      message: expect.stringContaining(advice)
    });
  });
});

it("lets go of the decoded photo when drawing fails", async () => {
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) => done(null));
  await expect(redrawPhoto(photo(), { longestEdge: 2000 })).rejects.toThrow();
  expect(close).toHaveBeenCalledOnce();
});

it("knows a HEIC photo by its name when the browser gives it no type", () => {
  expect(isPhoto(photo("a.heic", ""))).toBe(true);
  expect(isPhoto(photo("a.pdf", "application/pdf"))).toBe(false);
});

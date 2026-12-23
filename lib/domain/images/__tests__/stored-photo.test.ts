import { describe, expect, it } from "vitest";
import { parsePhoto, parsePhotoWidth, photoAddress, photoFromSignedUrl } from "@/lib/domain/images/stored-photo";

const signed = (photo: string, token: string) => `https://p.supabase.co/storage/v1/object/sign/${photo}?token=${token}`;

describe("photoFromSignedUrl", () => {
  it("gives the same photo for two different tokens", () => {
    const photo = "garment-cutouts/u1/draft-crops/s1/d1.jpg";
    expect(photoFromSignedUrl(signed(photo, "a"))).toBe(photo);
    expect(photoFromSignedUrl(signed(photo, "b"))).toBe(photo);
  });

  it.each([
    "blob:https://garderobe.test/1",
    "/cutouts/piece-bias-skirt.png",
    "https://shop.test/coat.jpg",
    signed("garment-3d-assets/u1/coat.glb", "a"),
    signed("garment-originals/u1/caf%C3%A9.jpg", "a")
  ])("leaves %s alone", (url) => expect(photoFromSignedUrl(url)).toBeNull());
});

describe("parsePhoto", () => {
  it("splits the bucket from the path", () => {
    expect(parsePhoto("garment-originals/u1/g1/a.jpg")).toEqual({ bucket: "garment-originals", path: "u1/g1/a.jpg" });
  });

  it.each(["", "garment-originals", "garment-originals/a.jpg", "other/u1/a.jpg", "garment-originals/u1/../../x", "garment-originals/u1//a.jpg", "garment-originals/u1/a.jpg?x=1"])(
    "refuses %j",
    (photo) => expect(parsePhoto(photo)).toBeNull()
  );
});

describe("widths", () => {
  it("rounds up to an allowed width, and stops at the largest", () => {
    expect(photoAddress("garment-originals/u1/a.jpg", 538)).toBe("/api/images?photo=garment-originals%2Fu1%2Fa.jpg&w=640");
    expect(photoAddress("garment-originals/u1/a.jpg", 3840)).toMatch(/&w=1600$/);
  });

  it.each([null, "", "639", "640.0", "99999"])("does not allow %j", (width) => expect(parsePhotoWidth(width)).toBeNull());
});

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CutoutTile } from "@/components/garderobe/cutout-tile";

afterEach(cleanup);

const signed = (token: string) => `https://p.supabase.co/storage/v1/object/sign/garment-cutouts/u1/pipeline-cutouts/a.png?token=${token}`;
const tile = (src: string | null) => <CutoutTile src={src} alt="a coat" sizes="46vw" />;

describe("a photo from Storage", () => {
  it("keeps one address when the signed address changes, and loads when it is needed", () => {
    const { rerender } = render(tile(signed("first")));
    const image = screen.getByRole("img");
    const before = image.getAttribute("srcset");
    expect(before).toContain("/api/images?photo=garment-cutouts%2Fu1%2Fpipeline-cutouts%2Fa.png&w=640 640w");
    expect(before).not.toContain("token");
    expect(image).toHaveAttribute("sizes", "46vw");
    expect(image).toHaveAttribute("loading", "lazy");

    rerender(tile(signed("second")));
    expect(screen.getByRole("img").getAttribute("srcset")).toBe(before);
  });

  it("falls back to the signed address when the resized copy cannot load", () => {
    render(tile(signed("first")));
    fireEvent.error(screen.getByRole("img"));
    expect(screen.getByRole("img")).toHaveAttribute("src", signed("first"));
  });

  it("shows a photo that was just chosen as it is", () => {
    render(tile("blob:https://garderobe.test/1"));
    expect(screen.getByRole("img")).toHaveAttribute("src", "blob:https://garderobe.test/1");
  });

  it("shows the striped tile when there is no photo", () => {
    render(tile(null));
    expect(screen.getByRole("img", { name: "a coat, no photo yet" })).toBeInTheDocument();
  });
});

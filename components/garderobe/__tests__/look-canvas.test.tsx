// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LookCanvas } from "../look-canvas";

afterEach(cleanup);

const piece = { garmentId: "a", category: "tops", previewUrl: null, x: 0.2, y: 0.3, z: 0, scale: 1, rotation: 0 };

describe("LookCanvas", () => {
  it("saves each position, and says when the save failed", async () => {
    const onSave = vi.fn(async () => ({ status: "error" as const, message: "We couldn't save the arrangement." }));
    render(<LookCanvas pieces={[piece]} onSave={onSave} />);
    // Nothing has moved, so there is nothing to save.
    expect(screen.queryByRole("button", { name: "save arrangement" })).not.toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("button", { name: "tops" }), { key: "ArrowRight" });
    fireEvent.click(screen.getByRole("button", { name: "save arrangement" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't save the arrangement.");
    expect(onSave).toHaveBeenCalledWith([{ garment_id: "a", x: 0.22, y: 0.3, z: 0, scale: 1, rotation: 0 }]);
  });
});

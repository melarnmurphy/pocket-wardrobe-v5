// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DestructiveActionButton } from "@/components/destructive-action-button";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("DestructiveActionButton", () => {
  it("acts only on a second press, and forgets the first after a pause", () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    render(
      <DestructiveActionButton
        idleLabel="remove"
        pendingLabel="removing"
        confirmLabel="confirm remove"
        buttonType="button"
        onConfirm={onConfirm}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "remove" }));
    expect(onConfirm).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(3000));
    fireEvent.click(screen.getByRole("button", { name: "remove" }));
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "confirm remove" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Dialog } from "@/components/garderobe";
import { IdCheckedBadge } from "@/components/garderobe/identity/id-checked-badge";

afterEach(cleanup);

const note = () => screen.queryByText(/Stripe checked this person's ID and a selfie in December 2026/);

describe("IdCheckedBadge", () => {
  it.each([null, undefined])("shows nothing at all for a person without a check (%s)", (checkedOn) => {
    const { container } = render(<IdCheckedBadge checkedOn={checkedOn} mode={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("explains itself on a press, and never vouches for the person", () => {
    const { container } = render(<IdCheckedBadge checkedOn="2026-12-01" mode="live" />);
    const badge = screen.getByRole("button", { name: "ID checked" });
    expect(note()).not.toBeVisible();

    fireEvent.click(badge);
    expect(badge).toHaveAttribute("aria-expanded", "true");
    expect(note()).toBeVisible();
    expect(note()).toHaveTextContent("It doesn't tell you what they're like to deal with, so meet somewhere public.");
    expect(container.textContent).not.toMatch(/\bsafe\b|trusted|verified/i);

    fireEvent.click(badge);
    expect(note()).not.toBeVisible();
  });

  it("says that a test badge is a test, and claims no real check", () => {
    const { container } = render(<IdCheckedBadge checkedOn="2026-12-23" mode="test" />);
    fireEvent.click(screen.getByRole("button", { name: "ID checked (test)" }));
    expect(screen.getByText(/No real ID was checked/)).toBeVisible();
    expect(container.textContent).not.toContain("Stripe checked");
  });

  it("closes on a press elsewhere", () => {
    render(<IdCheckedBadge checkedOn="2026-12-23" mode="live" />);
    fireEvent.click(screen.getByRole("button"));
    fireEvent.pointerDown(document.body);
    expect(note()).not.toBeVisible();
  });

  it("closes on Escape without closing the dialog around it", () => {
    const onClose = vi.fn();
    render(
      <Dialog open title="maya" confirmLabel="ok" onConfirm={() => {}} onClose={onClose}>
        <IdCheckedBadge checkedOn="2026-12-23" mode="live" />
      </Dialog>
    );
    const badge = screen.getByRole("button", { name: "ID checked" });
    badge.focus();
    fireEvent.click(badge);
    fireEvent.keyDown(badge, { key: "Escape" });
    expect(note()).not.toBeVisible();
    expect(onClose).not.toHaveBeenCalled();
    expect(badge).toHaveFocus();

    fireEvent.keyDown(badge, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

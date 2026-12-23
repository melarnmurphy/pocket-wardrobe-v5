// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { BottomSheet, SheetAction } from "@/components/garderobe/bottom-sheet";
import { Dialog } from "@/components/garderobe/dialog";
import { ModalBase } from "@/components/garderobe/modal-base";
import { SidePanel } from "@/components/garderobe/side-panel";

afterEach(cleanup);

const press = (key: string, init = {}) => fireEvent.keyDown(document.activeElement ?? document.body, { key, ...init });

function OneDialog() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>open</button>
      <Dialog open={open} onClose={() => setOpen(false)} title="take it down?" confirmLabel="take it down" onConfirm={() => {}} />
    </>
  );
}

function SheetThenDialog({ closeSheetFirst }: { closeSheetFirst: boolean }) {
  const [sheet, setSheet] = useState(false);
  const [dialog, setDialog] = useState(false);
  return (
    <>
      <button onClick={() => setSheet(true)}>open</button>
      <BottomSheet open={sheet} onClose={() => setSheet(false)} title="manage">
        <SheetAction
          onClick={() => {
            if (closeSheetFirst) setSheet(false);
            setDialog(true);
          }}
        >
          delete
        </SheetAction>
      </BottomSheet>
      <Dialog open={dialog} onClose={() => setDialog(false)} title="delete it?" confirmLabel="yes, delete" onConfirm={() => {}} />
    </>
  );
}

function openWith(name: string) {
  const button = screen.getByRole("button", { name });
  button.focus();
  fireEvent.click(button);
  return button;
}

describe("ModalBase", () => {
  it("moves focus in, keeps Tab inside, and returns focus on Escape", () => {
    render(<OneDialog />);
    const opener = openWith("open");

    const dialog = screen.getByRole("dialog", { name: "take it down?" });
    expect(dialog).toHaveFocus();

    press("Tab", { shiftKey: true });
    expect(screen.getByRole("button", { name: "take it down" })).toHaveFocus();
    press("Tab");
    expect(screen.getByRole("button", { name: "cancel" })).toHaveFocus();
    press("Tab", { shiftKey: true });
    expect(screen.getByRole("button", { name: "take it down" })).toHaveFocus();

    press("Escape");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("brings focus back in when it has dropped to the page behind", () => {
    render(<OneDialog />);
    openWith("open");
    (document.activeElement as HTMLElement).blur();

    press("Tab");
    expect(screen.getByRole("button", { name: "cancel" })).toHaveFocus();
  });

  it("wraps from the checked radio, because Tab leaves a radio group from there", () => {
    render(
      <ModalBase open onClose={vi.fn()} label="condition">
        <button>first</button>
        <input type="radio" name="condition" aria-label="new" defaultChecked />
        <input type="radio" name="condition" aria-label="good" />
      </ModalBase>
    );
    screen.getByRole("radio", { name: "new" }).focus();

    press("Tab");
    expect(screen.getByRole("button", { name: "first" })).toHaveFocus();
  });

  it("keeps an autoFocus child focused and still returns to the opener", () => {
    function WithField() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>open</button>
          <SidePanel open={open} onClose={() => setOpen(false)} title="price">
            <input aria-label="amount" autoFocus />
          </SidePanel>
        </>
      );
    }
    render(<WithField />);
    const opener = openWith("open");

    expect(screen.getByLabelText("amount")).toHaveFocus();
    press("Escape");
    expect(opener).toHaveFocus();
  });

  it("closes only the top modal, and keeps the page locked until the last one closes", () => {
    render(<SheetThenDialog closeSheetFirst={false} />);
    openWith("open");
    openWith("delete");
    expect(document.documentElement.style.overflow).toBe("hidden");

    press("Escape");
    expect(screen.queryByRole("dialog", { name: "delete it?" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "manage" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "delete" })).toHaveFocus();
    expect(document.documentElement.style.overflow).toBe("hidden");

    press("Escape");
    expect(document.documentElement.style.overflow).toBe("");
  });

  it("returns focus to the first opener when a sheet closes as its dialog opens", () => {
    render(<SheetThenDialog closeSheetFirst />);
    const opener = openWith("open");
    openWith("delete");
    expect(screen.getByRole("dialog", { name: "delete it?" })).toHaveFocus();

    press("Escape");
    expect(opener).toHaveFocus();
  });

  it("ignores Escape and the scrim when it must be answered", () => {
    const onClose = vi.fn();
    render(
      <ModalBase open onClose={onClose} label="age check" dismissible={false}>
        <button>yes</button>
      </ModalBase>
    );
    press("Escape");
    fireEvent.click(screen.getByRole("button", { name: "dismiss" }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("renders nothing while closed", () => {
    render(<SidePanel open={false} onClose={vi.fn()} title="price" />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.documentElement.style.overflow).toBe("");
  });
});

"use client";

import { ScanFace } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { IdentityCheck } from "@/lib/backend/schemas";
import { formatCheckMonth } from "./dates";

const EDGE_GAP = 20;

export type IdCheckedBadgeProps = {
  /** The date of a check that passed. The badge shows nothing without one, because the check is optional. */
  checkedOn: string | null | undefined;
  /** A test check reads as one, because no real ID was looked at. */
  mode: IdentityCheck["mode"] | undefined;
  className?: string;
};

/**
 * Says that Stripe checked this person's ID, and explains on a press what that
 * does and does not mean. It is a button, so it cannot sit inside a link.
 */
export function IdCheckedBadge({ checkedOn, mode, className = "" }: IdCheckedBadgeProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const noteRef = useRef<HTMLSpanElement>(null);
  const noteId = useId();

  useEffect(() => {
    if (!open) return;
    const closeFromOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !wrapperRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeFromOutside);
    return () => document.removeEventListener("pointerdown", closeFromOutside);
  }, [open]);

  // Near the right-hand edge, the note moves left by as much as it needs to stay on the screen.
  useLayoutEffect(() => {
    const note = noteRef.current;
    if (!open || !note) return;
    const overflow = note.getBoundingClientRect().right + EDGE_GAP - document.documentElement.clientWidth;
    if (overflow > 0) note.style.left = `${-overflow}px`;
  }, [open]);

  if (!checkedOn || !mode) return null;

  return (
    <span
      ref={wrapperRef}
      className={`relative inline-flex ${className}`}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        // Inside a dialog, Escape closes the note and leaves the dialog open.
        event.preventDefault();
        setOpen(false);
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={noteId}
        onClick={() => setOpen((current) => !current)}
        className="inline-flex min-h-6 items-center gap-s4 whitespace-nowrap rounded-pill border border-line-control px-2.5 py-[3px] text-meta text-ink hover:border-ink pointer-coarse:min-h-11"
      >
        <ScanFace size={14} strokeWidth={1.5} aria-hidden="true" />
        {mode === "test" ? "ID checked (test)" : "ID checked"}
      </button>
      <span
        ref={noteRef}
        id={noteId}
        hidden={!open}
        className={`${open ? "block" : "hidden"} absolute left-0 top-full z-20 mt-s4 w-64 rounded-control border border-line-control bg-cream p-s14 text-left text-body whitespace-normal text-slate`}
      >
        {mode === "test"
          ? "This badge is a test. No real ID was checked, so it tells you nothing about this person."
          : `Stripe checked this person's ID and a selfie in ${formatCheckMonth(checkedOn)}. It doesn't tell you what they're like to deal with, so meet somewhere public.`}
      </span>
    </span>
  );
}

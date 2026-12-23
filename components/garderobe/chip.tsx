import Link from "next/link";
import type { Route } from "next";
import type { ButtonHTMLAttributes } from "react";

export type ChipVariant = "available" | "selected" | "applied" | "add" | "good-news";

export type ChipProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ChipVariant;
  /** For a chip that turns on and off. Sets the look and tells assistive technology the state. */
  pressed?: boolean;
  /** Renders a link, for a filter held in the page address. */
  href?: string;
};

const VARIANT_CLASSES: Record<ChipVariant, string> = {
  available: "border border-line-control text-slate hover:border-ink hover:text-ink",
  selected: "border border-ink bg-ink font-medium text-cream hover:text-cream",
  applied: "border border-oxblood/40 bg-[#f0e6e2] font-medium text-oxblood",
  add: "border border-dashed border-line-control text-ink-meta hover:text-ink",
  "good-news": "border border-blush bg-blush font-medium text-blush-ink"
};

/** Shared by Chip and SegmentedChips. Touch screens get a 44px target. */
export const CHIP_SHAPE =
  "inline-flex min-h-8 items-center justify-center rounded-pill px-3 py-[6px] text-meta press pointer-coarse:min-h-11";

/** A chip can be pressed. Use Tag for a fact that cannot. */
export function Chip({ variant, pressed, href, className = "", children, ...props }: ChipProps) {
  const look = variant ?? (pressed ? "selected" : "available");
  const classes = [CHIP_SHAPE, VARIANT_CLASSES[look], "disabled:pointer-events-none disabled:opacity-45", className].join(" ");

  if (href !== undefined) {
    return (
      <Link href={href as Route} aria-current={look === "selected" ? "true" : undefined} className={classes}>
        {children}
      </Link>
    );
  }

  return (
    <button {...props} aria-pressed={pressed ?? props["aria-pressed"]} className={classes}>
      {children}
    </button>
  );
}

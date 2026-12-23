"use client";

import Link from "next/link";
import type { Route } from "next";
import type { ButtonHTMLAttributes, ComponentProps, MouseEvent, ReactNode } from "react";

export type PillVariant = "primary" | "neutral" | "secondary" | "on-blush";
export type PillSize = "regular" | "compact";

type PillLook = {
  variant?: PillVariant;
  /** `regular` is 52px high. `compact` is 44px, for modals, cards and toolbars. */
  size?: PillSize;
  fullWidth?: boolean;
};

export type PillButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  PillLook & {
    /**
     * Shows that the action is running. The button keeps its width and its focus,
     * and ignores further presses. Pass `false` rather than leaving it out when a
     * `pendingLabel` is set, so the width is right before the first press.
     */
    pending?: boolean;
    /** What the button says while pending, such as "saving". Three dots show without it. */
    pendingLabel?: string;
  };

const VARIANT_CLASSES: Record<PillVariant, string> = {
  primary: "bg-oxblood text-cream hover:bg-oxblood-dark hover:text-cream",
  neutral: "bg-ink text-cream hover:bg-ink-soft hover:text-cream",
  secondary: "border border-line-control bg-transparent text-ink hover:border-ink hover:text-ink",
  "on-blush": "bg-blush text-blush-ink hover:text-oxblood-dark"
};

function pillClasses({ variant = "primary", size = "regular", fullWidth = true }: PillLook, className: string) {
  return [
    "relative inline-flex items-center justify-center gap-2 rounded-pill text-center label-caps press",
    size === "compact" ? "h-11 px-s20" : "h-[52px] px-6",
    fullWidth ? "w-full" : "",
    VARIANT_CLASSES[variant],
    className
  ].join(" ");
}

/** The pill button. One primary button per screen or modal. */
export function PillButton({
  variant,
  size,
  fullWidth,
  pending,
  pendingLabel,
  disabled,
  onClick,
  className = "",
  children,
  ...props
}: PillButtonProps) {
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (pending) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    onClick?.(event);
  };

  return (
    <button
      {...props}
      disabled={disabled}
      aria-disabled={pending || undefined}
      aria-busy={pending || undefined}
      onClick={handleClick}
      className={pillClasses(
        { variant, size, fullWidth },
        `disabled:pointer-events-none disabled:opacity-45 ${pending ? "cursor-progress" : ""} ${className}`
      )}
    >
      {pending === undefined ? (
        children
      ) : (
        <PendingContent pending={pending} pendingLabel={pendingLabel}>
          {children}
        </PendingContent>
      )}
    </button>
  );
}

/** Stacks both labels in one grid cell, so the wider one always sets the width. */
function PendingContent({
  pending,
  pendingLabel,
  children
}: {
  pending: boolean;
  pendingLabel?: string;
  children: ReactNode;
}) {
  const cell = "col-start-1 row-start-1 inline-flex items-center justify-center gap-2";
  return (
    <span className="grid">
      <span className={`${cell} ${pending ? "invisible" : ""}`} aria-hidden={pending || undefined}>
        {children}
      </span>
      {pendingLabel ? (
        <span className={`${cell} ${pending ? "" : "invisible"}`} aria-hidden={!pending || undefined}>
          {pendingLabel}
        </span>
      ) : pending ? (
        <span className={cell}>
          <span className="sr-only">working</span>
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              aria-hidden="true"
              className="size-1 animate-dot rounded-full bg-current"
              style={{ animationDelay: `${dot * 160}ms` }}
            />
          ))}
        </span>
      ) : null}
    </span>
  );
}

export type PillLinkProps = Omit<ComponentProps<typeof Link>, "href"> & PillLook & { href: string };

/** A link that looks like a pill button. Use it when the press goes to another page. */
export function PillLink({ variant, size, fullWidth, href, className = "", children, ...props }: PillLinkProps) {
  return (
    <Link {...props} href={href as Route} className={pillClasses({ variant, size, fullWidth }, className)}>
      {children}
    </Link>
  );
}

/** The quietest action: underlined oxblood text with a full-height target. */
export function TextLink(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  const { className = "", children, ...rest } = props;
  return (
    <button
      {...rest}
      className={[
        "inline-flex h-[52px] items-center justify-center rounded-control text-body font-medium text-oxblood",
        "underline underline-offset-4 hover:text-oxblood-dark",
        "disabled:pointer-events-none disabled:opacity-45",
        className
      ].join(" ")}
    >
      {children}
    </button>
  );
}

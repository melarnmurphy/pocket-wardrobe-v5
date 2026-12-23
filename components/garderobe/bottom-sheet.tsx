"use client";

import { ChevronRight, X } from "lucide-react";
import { useId } from "react";
import type { ReactNode } from "react";
import { ModalBase } from "./modal-base";

export type BottomSheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
};

/** The bottom sheet. It edits one object, or offers a short list of actions on it. */
export function BottomSheet({ open, onClose, title, description, children }: BottomSheetProps) {
  const titleId = useId();
  const descriptionId = useId();

  return (
    <ModalBase
      open={open}
      onClose={onClose}
      placement="bottom"
      labelledBy={titleId}
      describedBy={description ? descriptionId : undefined}
      className="max-w-md px-s20 pb-[max(22px,env(safe-area-inset-bottom))] pt-s14"
    >
      <SheetHandle />
      <ModalHeader
        titleId={titleId}
        descriptionId={descriptionId}
        title={title}
        description={description}
        onClose={onClose}
      />
      {children}
    </ModalBase>
  );
}

export function SheetHandle({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`mx-auto mb-s14 h-[3px] w-[38px] rounded-pill bg-line-section ${className}`} />;
}

/** The title row shared by BottomSheet and SidePanel. */
export function ModalHeader({
  titleId,
  descriptionId,
  title,
  description,
  onClose
}: {
  titleId: string;
  descriptionId: string;
  title: string;
  description?: string;
  onClose: () => void;
}) {
  return (
    <div className="flex items-start gap-s14 pb-s14">
      <div className="min-w-0 flex-1">
        <h2 id={titleId} className="text-statement text-ink">
          {title}
        </h2>
        {description ? (
          <p id={descriptionId} className="pt-s4 text-body text-slate">
            {description}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        aria-label="close"
        onClick={onClose}
        className="-mr-3 -mt-2.5 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-meta hover:text-ink"
      >
        <X size={18} strokeWidth={1.5} aria-hidden="true" />
      </button>
    </div>
  );
}

export type SheetActionProps = {
  onClick?: () => void;
  destructive?: boolean;
  last?: boolean;
  children: ReactNode;
  /**
   * "button" (default) renders its own `<button type="button">`. "span" gives the
   * same look to a caller that is itself the button, such as a submit button in a
   * form, because a button cannot contain another button.
   */
  as?: "button" | "span";
};

/** One row of actions in a sheet. The destructive row goes last and has no chevron. */
export function SheetAction({ onClick, destructive = false, last = false, children, as = "button" }: SheetActionProps) {
  const className = [
    "flex min-h-11 w-full items-center justify-between gap-s14 py-[13px] text-left text-item",
    last ? "" : "border-b border-line",
    destructive ? "text-danger" : "text-ink hover:text-oxblood"
  ].join(" ");

  const content = (
    <>
      <span>{children}</span>
      {!destructive ? (
        <ChevronRight size={15} strokeWidth={1.5} aria-hidden="true" className="shrink-0 text-ink-meta" />
      ) : null}
    </>
  );

  if (as === "span") return <span className={className}>{content}</span>;

  return (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  );
}

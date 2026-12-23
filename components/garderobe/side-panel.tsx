"use client";

import { useId } from "react";
import type { ReactNode } from "react";
import { ModalHeader, SheetHandle } from "./bottom-sheet";
import { ModalBase } from "./modal-base";

export type SidePanelProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  /** Buttons that stay in view while the content scrolls. */
  footer?: ReactNode;
  children?: ReactNode;
};

/**
 * The side panel: 452px on the right edge, and a sheet on a narrow screen. Use it
 * for a form or detail that needs more room than a sheet while the page stays in view.
 */
export function SidePanel({ open, onClose, title, description, footer, children }: SidePanelProps) {
  const titleId = useId();
  const descriptionId = useId();

  return (
    <ModalBase
      open={open}
      onClose={onClose}
      placement="side"
      labelledBy={titleId}
      describedBy={description ? descriptionId : undefined}
      className="flex flex-col md:max-w-[452px]"
    >
      <div className="flex-1 px-s20 pb-s20 pt-s14 md:px-s32 md:pb-s32 md:pt-s32">
        <SheetHandle className="md:hidden" />
        <ModalHeader
          titleId={titleId}
          descriptionId={descriptionId}
          title={title}
          description={description}
          onClose={onClose}
        />
        {children}
      </div>
      {footer ? (
        <div className="sticky bottom-0 flex gap-s8 border-t border-line-section bg-paper-warm px-s20 pb-[max(14px,env(safe-area-inset-bottom))] pt-s14 md:px-s32">
          {footer}
        </div>
      ) : null}
    </ModalBase>
  );
}

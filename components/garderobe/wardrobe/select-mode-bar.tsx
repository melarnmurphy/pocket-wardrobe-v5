"use client";

import { PillButton } from "@/components/garderobe/pill-button";

type SelectModeBarProps = {
  selectedCount: number;
  onRequestDelete: () => void;
  onRequestNewCollection: () => void;
  onExit: () => void;
};

/** What can be done to the chosen pieces. It stays at the foot of the screen while the grid scrolls. */
export function SelectModeBar({ selectedCount, onRequestDelete, onRequestNewCollection, onExit }: SelectModeBarProps) {
  const nothingSelected = selectedCount === 0;
  const button = { type: "button", size: "compact", variant: "secondary", fullWidth: false } as const;

  return (
    <div
      role="region"
      aria-label="selected pieces"
      className="sticky bottom-0 z-[60] -mx-s20 flex flex-wrap items-center gap-s8 border-t border-line-section bg-paper-warm px-s20 pb-[max(14px,env(safe-area-inset-bottom))] pt-s14 md:-mx-s46 md:px-s46"
    >
      <p aria-live="polite" className="w-full text-body text-ink sm:mr-auto sm:w-auto">
        {selectedCount} selected
      </p>
      <PillButton {...button} className="px-s14!" onClick={onRequestNewCollection} disabled={nothingSelected}>
        new collection
      </PillButton>
      <PillButton {...button} className="px-s14!" onClick={onRequestDelete} disabled={nothingSelected}>
        delete {selectedCount}
      </PillButton>
      <PillButton {...button} variant="neutral" className="px-s14!" onClick={onExit}>
        done
      </PillButton>
    </div>
  );
}

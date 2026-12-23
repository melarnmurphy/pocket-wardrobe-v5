"use client";

import { BottomSheet, SheetAction } from "@/components/garderobe/bottom-sheet";

type PickerSheetProps = {
  open: boolean;
  title: string;
  options: string[];
  value: string | null;
  onSelect: (value: string) => void;
  onClose: () => void;
};

/** Chooses one value for a piece, such as its category, colour or fabric. */
export function PickerSheet({ open, title, options, value, onSelect, onClose }: PickerSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title={title}>
      {options.map((option, index) => (
        <SheetAction
          key={option}
          last={index === options.length - 1}
          onClick={() => {
            onSelect(option);
            onClose();
          }}
        >
          {option === value ? <span className="font-medium">{option}, chosen now</span> : option}
        </SheetAction>
      ))}
    </BottomSheet>
  );
}

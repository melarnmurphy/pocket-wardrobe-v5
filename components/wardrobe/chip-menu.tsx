"use client";

import { Check } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Chip } from "@/components/garderobe";

export type ChipMenuOption = { value: string; label: string };

const MENU_WIDTH = 224;

/** A chip that opens a short list of choices under it. */
function MenuChip({
  children,
  label,
  variant,
  options,
  value,
  onChange
}: {
  children: string;
  label: string;
  variant: "add" | "available";
  options: ChipMenuOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [opensLeft, setOpensLeft] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [isOpen]);

  return (
    <div
      ref={rootRef}
      className="relative"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !isOpen) return;
        event.preventDefault();
        setIsOpen(false);
        rootRef.current?.querySelector("button")?.focus();
      }}
      onBlur={(event) => {
        // Focus moving to nothing is a press on a part of the list that is not a button.
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setIsOpen(false);
      }}
    >
      <Chip
        type="button"
        variant={variant}
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        onClick={(event) => {
          // The list opens towards the middle of a narrow screen, so it is never cut off.
          setOpensLeft(event.currentTarget.getBoundingClientRect().left + MENU_WIDTH > window.innerWidth);
          setIsOpen((current) => !current);
        }}
      >
        {children}
      </Chip>
      {isOpen ? (
        <ul
          id={menuId}
          aria-label={label}
          style={{ width: MENU_WIDTH }}
          className={`absolute top-full z-30 mt-s8 max-h-72 overflow-y-auto rounded-control border border-line-control bg-cream py-s4 ${opensLeft ? "right-0" : "left-0"}`}
        >
          {options.map((option) => {
            const isChosen = option.value === value;
            return (
              <li key={option.value}>
                <button
                  type="button"
                  aria-pressed={isChosen}
                  onClick={() => {
                    onChange(option.value);
                    setIsOpen(false);
                    rootRef.current?.querySelector("button")?.focus();
                  }}
                  className={`flex min-h-11 w-full items-center justify-between gap-s14 px-s14 text-left text-body hover:bg-fill focus-visible:-outline-offset-2 ${isChosen ? "text-ink" : "text-slate"}`}
                >
                  {option.label}
                  {isChosen ? <Check size={14} strokeWidth={1.5} aria-hidden="true" className="shrink-0" /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

/** A filter with one answer. Once it is on, pressing the chip takes it off. */
export function FilterChip({
  label,
  value,
  onChange,
  options
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: ChipMenuOption[];
}) {
  if (value !== "all") {
    const chosen = options.find((option) => option.value === value)?.label ?? value;
    return (
      <Chip
        type="button"
        variant="applied"
        aria-label={`${chosen}, remove the ${label} filter`}
        onClick={() => onChange("all")}
      >
        {chosen} ×
      </Chip>
    );
  }

  return (
    <MenuChip label={label} variant="add" options={options} value={value} onChange={onChange}>
      {`+ ${label}`}
    </MenuChip>
  );
}

/** The order of a list. There is always one, so it can be changed but not removed. */
export function SortChip({
  value,
  onChange,
  options
}: {
  value: string;
  onChange: (value: string) => void;
  options: ChipMenuOption[];
}) {
  const chosen = options.find((option) => option.value === value) ?? options[0];
  return (
    <MenuChip label="sort by" variant="available" options={options} value={chosen.value} onChange={onChange}>
      {`sort: ${chosen.label}`}
    </MenuChip>
  );
}

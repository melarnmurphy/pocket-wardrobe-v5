"use client";

import { useId } from "react";
import type { ReactNode } from "react";
import { CHIP_SHAPE } from "./chip";
import { FieldError } from "./field";

export type RadioCardGroupProps = {
  /** The question the cards answer. */
  legend: string;
  hideLegend?: boolean;
  hint?: string;
  error?: string | null;
  children: ReactNode;
};

/** Wraps RadioCards that answer one question. */
export function RadioCardGroup({ legend, hideLegend = false, hint, error, children }: RadioCardGroupProps) {
  const id = useId();
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ");
  return (
    <fieldset aria-describedby={describedBy || undefined} className="min-w-0">
      <legend className={hideLegend ? "sr-only" : "pb-s8 text-body text-ink"}>{legend}</legend>
      {hint ? (
        <p id={`${id}-hint`} className="pb-s8 text-meta text-ink-meta">
          {hint}
        </p>
      ) : null}
      <div className="flex flex-col gap-s8">{children}</div>
      {error ? (
        <div className="pt-s8">
          <FieldError id={`${id}-error`}>{error}</FieldError>
        </div>
      ) : null}
    </fieldset>
  );
}

export type RadioCardProps = {
  name: string;
  value: string;
  label: string;
  /** One line on what choosing this means. */
  description?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
};

/** One choice with a line of explanation. Use two to four in a RadioCardGroup. */
export function RadioCard({ name, value, label, description, checked, defaultChecked, onChange, required, disabled }: RadioCardProps) {
  const id = useId();
  return (
    <div className="relative">
      <input
        id={id}
        type="radio"
        name={name}
        value={value}
        checked={checked}
        defaultChecked={defaultChecked}
        onChange={onChange ? () => onChange(value) : undefined}
        readOnly={checked !== undefined && !onChange ? true : undefined}
        required={required}
        disabled={disabled}
        aria-describedby={description ? `${id}-description` : undefined}
        className="peer absolute left-[14px] top-[14px] size-4 appearance-none rounded-full border-[1.5px] border-line-control checked:border-[5px] checked:border-oxblood focus-visible:outline-none"
      />
      <label
        htmlFor={id}
        className={[
          "block min-h-11 cursor-pointer rounded-control py-3 pl-[42px] pr-[14px] shadow-[inset_0_0_0_1px_var(--color-line-control)]",
          "hover:shadow-[inset_0_0_0_1px_var(--color-ink)] peer-checked:shadow-[inset_0_0_0_1.5px_var(--color-oxblood)]",
          "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-oxblood",
          "peer-disabled:cursor-default peer-disabled:opacity-45"
        ].join(" ")}
      >
        <span className="block text-item text-ink">{label}</span>
        {description ? (
          <span id={`${id}-description`} className="block pt-s4 text-meta text-ink-meta">
            {description}
          </span>
        ) : null}
      </label>
    </div>
  );
}

export type SegmentedChipsProps<Value extends string = string> = {
  /** The question the chips answer, such as "distance". */
  legend: string;
  hideLegend?: boolean;
  name?: string;
  options: { value: Value; label: string; disabled?: boolean }[];
  value: Value;
  onChange: (value: Value) => void;
};

/** One choice from a few short words, shown side by side. Arrow keys move between them. */
export function SegmentedChips<Value extends string>({
  legend,
  hideLegend = false,
  name,
  options,
  value,
  onChange
}: SegmentedChipsProps<Value>) {
  const generatedName = useId();
  return (
    <fieldset className="min-w-0">
      <legend className={hideLegend ? "sr-only" : "pb-s8 text-body text-ink"}>{legend}</legend>
      <div className="flex flex-wrap gap-s8">
        {options.map((option) => (
          <label
            key={option.value}
            className={[
              CHIP_SHAPE,
              "relative cursor-pointer border border-line-control text-slate hover:border-ink hover:text-ink",
              "has-checked:border-ink has-checked:bg-ink has-checked:font-medium has-checked:text-cream",
              "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-oxblood",
              "has-disabled:pointer-events-none has-disabled:opacity-45"
            ].join(" ")}
          >
            <input
              type="radio"
              name={name ?? generatedName}
              value={option.value}
              checked={option.value === value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

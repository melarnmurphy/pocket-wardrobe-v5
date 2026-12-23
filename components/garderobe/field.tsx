"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { formatAud, parseAudToCents } from "./format";

type FieldText = {
  /** Always visible. A placeholder is never a replacement for a label. */
  label: string;
  /** One sentence that helps before the person types. */
  hint?: string;
  /** What is wrong and how to fix it. Replaces the hint's place in the reading order, not the hint. */
  error?: string | null;
  /** Adds "optional" beside the label. Required is the unmarked case. */
  optional?: boolean;
  className?: string;
};

type FieldShellProps = FieldText & {
  id: string;
  children: (control: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
};

function FieldShell({ id, label, hint, error, optional, className = "", children }: FieldShellProps) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ");

  return (
    <div className={`flex flex-col gap-s8 ${className}`}>
      <div className="flex items-baseline justify-between gap-s14">
        <label htmlFor={id} className="text-body text-ink">
          {label}
        </label>
        {optional ? <span className="text-meta text-ink-meta">optional</span> : null}
      </div>
      {children({
        id,
        "aria-describedby": describedBy || undefined,
        "aria-invalid": error ? true : undefined
      })}
      {hint ? (
        <p id={hintId} className="text-meta text-ink-meta">
          {hint}
        </p>
      ) : null}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}

/** The error line. The rule at its left edge means that colour is not the only signal. */
export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="border-l-2 border-danger pl-s8 text-meta font-medium text-danger">
      {children}
    </p>
  );
}

// 16px on a phone, because iOS zooms the page when a smaller field takes focus.
const CONTROL = [
  "w-full rounded-control border bg-cream px-3 text-base text-ink md:text-item",
  "disabled:opacity-45 aria-invalid:border-danger border-line-control hover:border-ink"
].join(" ");

export type FieldProps = FieldText & Omit<InputHTMLAttributes<HTMLInputElement>, "className">;

/** A single-line text field. */
export function Field({ label, hint, error, optional, className, id, ...input }: FieldProps) {
  const generatedId = useId();
  return (
    <FieldShell {...{ label, hint, error, optional, className }} id={id ?? generatedId}>
      {(control) => <input type="text" {...input} {...control} className={`${CONTROL} h-11`} />}
    </FieldShell>
  );
}

export type TextAreaProps = FieldText & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className">;

/** A field for more than one line, such as a listing description. */
export function TextArea({ label, hint, error, optional, className, id, rows = 4, ...textarea }: TextAreaProps) {
  const generatedId = useId();
  return (
    <FieldShell {...{ label, hint, error, optional, className }} id={id ?? generatedId}>
      {(control) => (
        <textarea rows={rows} {...textarea} {...control} className={`${CONTROL} min-h-11 resize-y py-2.5 leading-normal`} />
      )}
    </FieldShell>
  );
}

export type SelectOption = { value: string; label: string; disabled?: boolean };

export type SelectProps = FieldText &
  Omit<SelectHTMLAttributes<HTMLSelectElement>, "className" | "children" | "multiple" | "size"> & {
    options: SelectOption[];
    /** An empty first choice, such as "choose a condition". */
    placeholder?: string;
  };

/** The device's own select, for five or more choices. Use RadioCard or SegmentedChips for fewer. */
export function Select({ label, hint, error, optional, className, id, options, placeholder, ...select }: SelectProps) {
  const generatedId = useId();
  const uncontrolledStart =
    placeholder && select.value === undefined && select.defaultValue === undefined ? { defaultValue: "" } : {};

  return (
    <FieldShell {...{ label, hint, error, optional, className }} id={id ?? generatedId}>
      {(control) => (
        <div className="relative">
          <select
            {...uncontrolledStart}
            {...select}
            {...control}
            className={`${CONTROL} h-11 appearance-none pr-10`}
          >
            {placeholder ? (
              <option value="" disabled={!optional}>
                {placeholder}
              </option>
            ) : null}
            {options.map((option) => (
              <option key={option.value} value={option.value} disabled={option.disabled}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown
            size={16}
            strokeWidth={1.5}
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-meta"
          />
        </div>
      )}
    </FieldShell>
  );
}

export type MoneyFieldProps = FieldText & {
  /** The form field name. The form receives whole cents, so A$45.50 arrives as 4550. */
  name?: string;
  defaultValueCents?: number | null;
  /** Receives cents, or null while the field is empty or is not an amount. */
  onChangeCents?: (cents: number | null) => void;
  required?: boolean;
  disabled?: boolean;
  id?: string;
};

function centsToText(cents: number | null | undefined) {
  return cents === null || cents === undefined ? "" : formatAud(cents).replace(/^A\$|,/g, "");
}

/**
 * An amount in Australian dollars, set as a large numeral on a rule. An empty
 * field means that there is no price, which is never the same as A$0.
 */
export function MoneyField({
  label,
  hint,
  error,
  optional,
  className,
  name,
  defaultValueCents,
  onChangeCents,
  required,
  disabled,
  id
}: MoneyFieldProps) {
  const generatedId = useId();
  const [text, setText] = useState(() => centsToText(defaultValueCents));
  const [touched, setTouched] = useState(false);

  const cents = parseAudToCents(text);
  const unreadable = text.trim() !== "" && cents === null;
  const shownError = error ?? (touched && unreadable ? "Enter an amount in dollars, such as 45 or 45.50." : null);

  return (
    <FieldShell {...{ label, hint, optional, className }} error={shownError} id={id ?? generatedId}>
      {(control) => (
        <div
          className={[
            "flex items-baseline gap-s8 border-b pb-s8 has-focus-visible:border-oxblood has-focus-visible:shadow-[0_1.5px_0_0_var(--oxblood)]",
            shownError ? "border-danger" : "border-ink"
          ].join(" ")}
        >
          <span aria-hidden="true" className="text-numeral-sm text-ink-meta">
            A$
          </span>
          <input
            {...control}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            required={required}
            disabled={disabled}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              onChangeCents?.(parseAudToCents(event.target.value));
            }}
            onBlur={() => setTouched(true)}
            className="w-full min-w-0 rounded-none border-0 bg-transparent p-0 text-numeral-md text-ink focus:bg-transparent focus:shadow-none focus-visible:outline-none disabled:opacity-45"
          />
          {name ? <input type="hidden" name={name} value={cents ?? ""} disabled={disabled} /> : null}
        </div>
      )}
    </FieldShell>
  );
}

import type { ReactNode } from "react";

export type FilterBarProps = {
  /** Names the group for assistive technology, such as "filter nearby pieces". */
  label: string;
  /** Chips and SegmentedChips. */
  children: ReactNode;
  /** How many results are showing. It is announced when it changes. */
  result?: string;
  /** A link or button that clears the filters. Show it only when a filter is on. */
  reset?: ReactNode;
};

/** The filters for a list, between two hairlines. */
export function FilterBar({ label, children, result, reset }: FilterBarProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap items-center gap-x-s20 gap-y-s14 border-y border-line-section py-s14"
    >
      <div className="flex min-w-0 flex-1 basis-64 flex-wrap items-center gap-s8">{children}</div>
      {reset}
      {result ? (
        <p aria-live="polite" className="text-meta text-ink-meta">
          {result}
        </p>
      ) : null}
    </div>
  );
}

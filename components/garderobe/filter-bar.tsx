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

/** The filters for a list, between two hairlines. A phone keeps them on one line that scrolls. */
export function FilterBar({ label, children, result, reset }: FilterBarProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap items-center gap-x-s20 gap-y-s14 border-y border-line-section py-s14 max-md:gap-y-s4 max-md:pb-s8"
    >
      <div className="flex scroll-row min-w-0 flex-1 basis-64 items-center gap-s8 max-md:basis-[calc(100%+40px)] md:flex-wrap">{children}</div>
      {reset ? <div className="max-md:order-last max-md:ml-auto">{reset}</div> : null}
      {result ? (
        <p aria-live="polite" className="flex items-center text-meta text-ink-meta max-md:min-h-8">
          {result}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Page frames, copied from the pages they stand in for, so that nothing shifts
 * sideways when the real page arrives. "inherit" is for a page whose layout
 * already sets the width.
 */
const WIDTHS = {
  inherit: "px-4 py-6 md:px-0",
  compact: "mx-auto max-w-[520px] px-5 py-6 pb-16",
  narrow: "mx-auto max-w-[560px] px-5 py-6 pb-16",
  medium: "pw-shell max-w-5xl md:px-10",
  today: "mx-auto max-w-[1120px] px-6 py-8 md:px-10",
  wide: "pw-shell max-w-6xl",
  upload: "mx-auto w-full max-w-[1240px] px-5 py-8 pb-16 lg:px-10",
  workspace: "pw-shell max-w-7xl md:px-10",
  full: "pw-shell"
} as const;

const GRIDS = {
  closet: { columns: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6", cell: "aspect-[3/4]", count: 12 },
  pair: { columns: "grid-cols-2", cell: "aspect-[3/4]", count: 6 },
  cards: { columns: "grid-cols-1 xl:grid-cols-2", cell: "h-48", count: 6 },
  month: { columns: "grid-cols-7", cell: "aspect-square", count: 35 }
} as const;

export type PageSkeletonProps = {
  variant: "grid" | "list" | "detail" | "form" | "split";
  width: keyof typeof WIDTHS;
  /** For the grid variant: the column pattern of the page. */
  grid?: keyof typeof GRIDS;
};

/**
 * The one loading state for a page: still paper blocks in the shape of what is
 * coming, with no movement. Assistive technology hears a single "Loading".
 */
export function PageSkeleton({ variant, width, grid = "closet" }: PageSkeletonProps) {
  return (
    <div className={WIDTHS[width]} aria-busy="true" data-skeleton={variant}>
      <p role="status" className="sr-only">Loading</p>
      <div aria-hidden="true">
        <Block className="h-3 w-24" />
        <Block className="mt-4 h-9 w-64 max-w-full" />
        <div className="mt-8">
          {variant === "grid" ? <Grid pattern={grid} /> : null}
          {variant === "list" ? <Rows count={6} /> : null}
          {variant === "detail" ? <Detail /> : null}
          {variant === "form" ? <Fields /> : null}
          {variant === "split" ? <Split /> : null}
        </div>
      </div>
    </div>
  );
}

function Block({ className }: { className: string }) {
  return <div className={`rounded-[4px] bg-[var(--paper)] ${className}`} />;
}

function Grid({ pattern }: { pattern: keyof typeof GRIDS }) {
  const { columns, cell, count } = GRIDS[pattern];
  return (
    <div className={`grid gap-[18px] ${columns}`}>
      {Array.from({ length: count }, (_, index) => (
        <Block key={index} className={cell} />
      ))}
    </div>
  );
}

function Rows({ count }: { count: number }) {
  return (
    <div className="border-t border-[var(--line)]">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex items-center gap-4 border-b border-[var(--line)] py-4">
          <Block className="h-14 w-14 flex-none" />
          <div className="flex-1">
            <Block className="h-3 w-2/3" />
            <Block className="mt-3 h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Detail() {
  return (
    <>
      <div className="grid grid-cols-[140px_1fr] gap-5">
        <Block className="aspect-[3/4]" />
        <div>
          <Block className="h-4 w-3/4" />
          <Block className="mt-3 h-3 w-1/2" />
          <Block className="mt-3 h-3 w-1/3" />
        </div>
      </div>
      <div className="mt-8 border-t border-[var(--line)] pt-6">
        <Block className="h-3 w-full" />
        <Block className="mt-3 h-3 w-5/6" />
        <Block className="mt-3 h-3 w-2/3" />
      </div>
    </>
  );
}

function Fields() {
  return (
    <>
      {[0, 1, 2, 3].map((index) => (
        <div key={index} className="pb-6">
          <Block className="h-3 w-24" />
          <Block className="mt-3 h-11 w-full" />
        </div>
      ))}
      <Block className="h-[52px] w-full rounded-[100px]" />
    </>
  );
}

function Split() {
  return (
    <div className="grid gap-10 border-t border-[var(--line)] pt-8 xl:grid-cols-[minmax(280px,.75fr)_minmax(0,1.25fr)]">
      <div>
        <Fields />
      </div>
      <Rows count={4} />
    </div>
  );
}

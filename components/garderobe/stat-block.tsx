import type { ReactNode } from "react";

export type StatBlockProps = {
  /** The figure, already formatted. Leave the block out when there is no figure. */
  value: string;
  label: string;
  note?: string;
  size?: "sm" | "md" | "lg";
  /** `attention` is for the one figure that needs acting on. `positive` is for money made or saved. */
  tone?: "ink" | "attention" | "positive";
};

const SIZE = { sm: "text-numeral-sm", md: "text-numeral-md", lg: "text-numeral-lg" };
const TONE = { ink: "text-ink", attention: "text-oxblood", positive: "text-sage" };

/** A large light numeral with a short label. It reads as one phrase, such as "41 times worn". */
export function StatBlock({ value, label, note, size = "md", tone = "ink" }: StatBlockProps) {
  return (
    <div className="min-w-0">
      <p>
        <span className={`block ${SIZE[size]} ${TONE[tone]}`}>{value}</span>{" "}
        <span className="block pt-s8 text-body text-slate">{label}</span>
      </p>
      {note ? <p className="pt-s4 text-meta text-ink-meta">{note}</p> : null}
    </div>
  );
}

/** Two to four StatBlocks in a row, divided by hairlines. */
export function StatGroup({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-x-s20 gap-y-s32 border-y border-line-section py-s20 md:auto-cols-fr md:grid-flow-col md:grid-cols-none md:gap-x-0 md:divide-x md:divide-line-section md:[&>*:not(:first-child)]:pl-s20">
      {children}
    </div>
  );
}

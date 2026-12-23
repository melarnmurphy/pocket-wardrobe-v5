import type { ReactNode } from "react";

export type TagTone = "neutral" | "highlight" | "strong" | "positive" | "attention" | "question";

export type TagProps = {
  tone?: TagTone;
  className?: string;
  children: ReactNode;
};

const TONE_CLASSES: Record<TagTone, string> = {
  neutral: "bg-fill text-slate-dark",
  highlight: "bg-blush text-blush-ink",
  strong: "bg-ink text-cream",
  positive: "bg-sage/15 text-[#3d4f3e]",
  attention: "border border-oxblood/40 bg-cream text-oxblood",
  question: "border border-dashed border-oxblood bg-cream text-oxblood"
};

/**
 * A short fact that cannot be pressed. `question` marks a guess that needs checking,
 * and `positive` is only for a good status such as sold.
 */
export function Tag({ tone = "neutral", className = "", children }: TagProps) {
  return (
    <span
      className={`inline-flex min-h-6 items-center whitespace-nowrap rounded-pill px-2.5 py-[3px] text-meta ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

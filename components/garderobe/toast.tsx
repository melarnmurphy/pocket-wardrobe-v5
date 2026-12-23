import { Check } from "lucide-react";
import type { ReactNode } from "react";

type PillToastProps = {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: ReactNode;
};

/** The toast. It reports a result and carries at most one action, usually "undo". */
export function PillToast({ message, actionLabel, onAction, icon }: PillToastProps) {
  return (
    <div
      role="status"
      className="flex animate-pop items-center gap-3 rounded-pill bg-ink px-[18px] py-[10px] [--focus-ring:var(--blush)]"
    >
      <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-blush text-blush-ink">
        {icon ?? <Check size={13} strokeWidth={1.5} />}
      </span>
      <span className="flex-1 text-body text-cream">{message}</span>
      {actionLabel ? (
        <button
          type="button"
          onClick={onAction}
          className="-mr-2 flex min-h-8 items-center rounded-pill px-2 text-blush label-caps pointer-coarse:min-h-11"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

import type { ReactNode } from "react";
import type { TemplateElement } from "./frame";

export type SplitViewProps = {
  /** The heading above the list. */
  listHeader: ReactNode;
  list: ReactNode;
  /** What is open, with its status and a link to it. */
  detailHeader?: ReactNode;
  /** The open item, or an EmptyState when nothing is open. */
  detail: ReactNode;
  /** Names the scrolling detail region, such as "messages with maya". */
  detailLabel: string;
  /** Stays below the detail, such as the message field. */
  composer?: ReactNode;
  /** Which side a phone shows, because only one fits. Take it from the page address. */
  active: "list" | "detail";
  /** The height on a wide screen. The default fills the window. */
  height?: string;
  as?: TemplateElement;
};

/** A list with the open item beside it: threads and handovers. */
export function SplitView({
  listHeader,
  list,
  detailHeader,
  detail,
  detailLabel,
  composer,
  active,
  height = "100dvh",
  as: Element = "main"
}: SplitViewProps) {
  return (
    <Element
      className="grid min-h-0 md:h-(--split-height) md:grid-cols-[minmax(260px,330px)_minmax(0,1fr)]"
      // The page-wide padding under <main> would leave a gap below the composer.
      style={{ "--split-height": height, paddingBottom: 0 } as React.CSSProperties}
    >
      <div
        className={`min-h-0 flex-col border-line-section md:flex md:border-r ${active === "list" ? "flex" : "hidden"}`}
      >
        <div className="border-b border-line-section px-s20 pb-s14 pt-s20">{listHeader}</div>
        <div className="min-h-0 flex-1 overflow-y-auto">{list}</div>
      </div>
      <div className={`min-h-0 min-w-0 flex-col md:flex ${active === "detail" ? "flex" : "hidden"}`}>
        {detailHeader ? <div className="border-b border-line-section px-s20 py-s14 md:px-s32">{detailHeader}</div> : null}
        <div
          role="region"
          aria-label={detailLabel}
          tabIndex={0}
          className="min-h-0 flex-1 overflow-y-auto px-s20 py-s20 focus-visible:-outline-offset-2 md:px-s32"
        >
          {detail}
        </div>
        {composer ? (
          <div className="sticky bottom-0 border-t border-line-section bg-paper-warm px-s20 pb-[max(14px,env(safe-area-inset-bottom))] pt-s14 md:static md:px-s32">
            {composer}
          </div>
        ) : null}
      </div>
    </Element>
  );
}

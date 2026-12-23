import type { ReactNode } from "react";
import { PageFrame, type TemplateElement } from "./frame";

export type DetailPageProps = {
  /** A BackLink to the list this came from. */
  back?: ReactNode;
  /** The garment. One lifted CutoutTile, or a set of photos. */
  media: ReactNode;
  /** The name, the price and the facts. Start it with the page's h1. */
  summary: ReactNode;
  /** One or two compact pill buttons. They stay on screen on a phone. */
  actions?: ReactNode;
  /** PageSections below, at full width. */
  children?: ReactNode;
  as?: TemplateElement;
};

/** One thing in full: a piece, a look, a listing. The garment leads and the facts follow. */
export function DetailPage({ back, media, summary, actions, children, as }: DetailPageProps) {
  return (
    <PageFrame as={as}>
      {back}
      {/* A phone uses one flex column, so the actions can stick for its whole length and not just beside the summary. */}
      <div className="flex flex-col gap-s20 pb-s32 md:grid md:grid-cols-12 md:gap-x-s46 md:pb-s46">
        <div className="min-w-0 md:col-span-7">{media}</div>
        <div className="contents md:col-span-5 md:block md:min-w-0">
          <div className="contents md:sticky md:top-s32 md:flex md:flex-col md:gap-s20">
            <div className="flex min-w-0 flex-col gap-s20">{summary}</div>
            {actions ? (
              <div className="sticky bottom-0 z-10 -mx-s20 flex gap-s8 border-t border-line-section bg-paper-warm px-s20 pb-[max(14px,env(safe-area-inset-bottom))] pt-s14 md:static md:mx-0 md:border-0 md:bg-transparent md:p-0">
                {actions}
              </div>
            ) : null}
          </div>
        </div>
      </div>
      {children}
    </PageFrame>
  );
}

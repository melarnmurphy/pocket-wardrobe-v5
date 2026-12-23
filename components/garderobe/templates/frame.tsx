import type { ReactNode } from "react";

/** `main` for a page. `div` only when a template is shown inside another page. */
export type TemplateElement = "main" | "div";

export const GUTTER = "px-s20 md:px-s46";

/** One content width per page, with the same gutters everywhere. */
export function PageFrame({
  as: Element = "main",
  width = "wide",
  children
}: {
  as?: TemplateElement;
  width?: "wide" | "reading";
  children: ReactNode;
}) {
  return (
    <Element
      className={`mx-auto w-full ${width === "reading" ? "max-w-[calc(var(--container-reading)+92px)]" : "max-w-[calc(var(--container-wide)+92px)]"} ${GUTTER} pt-s20 md:pt-s46`}
    >
      {children}
    </Element>
  );
}

/** A titled section of a page, opened by a hairline. */
export function PageSection({
  title,
  action,
  as: Heading = "h2",
  children
}: {
  title: string;
  action?: ReactNode;
  as?: "h2" | "h3" | "h4";
  children: ReactNode;
}) {
  return (
    <section className="border-t border-line-section py-s32">
      <div className="flex items-baseline justify-between gap-s20 pb-s20">
        <Heading className="text-section text-ink">{title}</Heading>
        {action}
      </div>
      {children}
    </section>
  );
}

/** The grid for ListingCard and other cut-out cards: two columns on a phone, four at full width. */
export function CardGrid({ columns = 4, children }: { columns?: 3 | 4; children: ReactNode }) {
  return (
    <div
      className={`grid grid-cols-2 gap-x-s14 gap-y-s32 md:grid-cols-3 md:gap-x-s20 ${columns === 4 ? "lg:grid-cols-4" : ""}`}
    >
      {children}
    </div>
  );
}

import type { ReactNode } from "react";
import { PageFrame, type TemplateElement } from "./frame";

export type ListPageProps = {
  /** A PageHeader. */
  header: ReactNode;
  /** A FilterBar. */
  filters?: ReactNode;
  /** A line above the list, such as an ErrorState for one part of it. */
  notice?: ReactNode;
  /** A CardGrid, HairlineListRows, an EmptyState or an ErrorState. */
  children: ReactNode;
  /** Paging, or a "show more" button. */
  footer?: ReactNode;
  as?: TemplateElement;
};

/** A collection to look through: the wardrobe, the wishlist, my listings. */
export function ListPage({ header, filters, notice, children, footer, as }: ListPageProps) {
  return (
    <PageFrame as={as}>
      {header}
      {filters ? <div className="pt-s20 md:pt-s32">{filters}</div> : null}
      {notice ? <div className="pt-s20">{notice}</div> : null}
      <div className="pt-s20 md:pt-s32">{children}</div>
      {footer ? <div className="flex justify-center pt-s46">{footer}</div> : null}
    </PageFrame>
  );
}

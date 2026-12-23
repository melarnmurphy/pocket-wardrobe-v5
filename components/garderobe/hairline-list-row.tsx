import Link from "next/link";
import type { Route } from "next";
import type { ReactNode } from "react";

export type HairlineListRowProps = {
  /** Free content. Leave it out and use the slots below for the standard row. */
  children?: ReactNode;
  /** A CutoutTile or an avatar. */
  leading?: ReactNode;
  title?: ReactNode;
  meta?: ReactNode;
  /** A price, a figure, a Tag or a control. */
  trailing?: ReactNode;
  /** Makes the whole row a link. The row must not then hold another control. */
  href?: string;
  /** The last row in a list carries no rule. */
  last?: boolean;
  className?: string;
};

/** A full-width row separated by a hairline. */
export function HairlineListRow({
  children,
  leading,
  title,
  meta,
  trailing,
  href,
  last = false,
  className = ""
}: HairlineListRowProps) {
  const classes = ["flex items-center gap-[13px] py-[14px]", last ? "" : "border-b border-line", className].join(" ");

  const content =
    title !== undefined ? (
      <>
        {leading ? <div className="w-[52px] shrink-0">{leading}</div> : null}
        <div className="min-w-0 flex-1">
          <div className="text-item text-ink group-hover/row:text-oxblood">{title}</div>
          {meta ? <div className="pt-s4 text-meta text-ink-meta">{meta}</div> : null}
        </div>
        {trailing ? <div className="shrink-0 text-right text-item text-ink">{trailing}</div> : null}
        {children}
      </>
    ) : (
      children
    );

  if (href !== undefined) {
    return (
      <Link href={href as Route} className={`group/row text-ink ${classes}`}>
        {content}
      </Link>
    );
  }

  return <div className={classes}>{content}</div>;
}

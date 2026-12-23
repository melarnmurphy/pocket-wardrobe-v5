import Link from "next/link";
import type { Route } from "next";
import type { ReactNode } from "react";

export type PageHeaderProps = {
  title: string;
  /** One line of facts about the page, such as counts. */
  summary?: ReactNode;
  back?: { href: string; label: string };
  /** At most one primary PillButton, with quieter actions beside it. */
  actions?: ReactNode;
  /** The heading level. A page has one h1, so change this only inside another page. */
  as?: "h1" | "h2" | "h3" | "h4";
};

/** The top of a page. */
export function PageHeader({ title, summary, back, actions, as: Heading = "h1" }: PageHeaderProps) {
  return (
    <header>
      {back ? <BackLink {...back} /> : null}
      <div className="flex flex-wrap items-end justify-between gap-x-s32 gap-y-s20">
        <div className="min-w-0">
          <Heading className="text-title text-balance text-ink md:text-display">{title}</Heading>
          {summary ? <p className="pt-s8 text-body text-slate">{summary}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-s8">{actions}</div> : null}
      </div>
    </header>
  );
}

/** The way back to the page above. It names that page rather than saying "back". */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href as Route}
      className="mb-s8 inline-flex min-h-8 items-center gap-s8 text-meta text-ink-meta hover:text-oxblood max-md:-mt-s14 max-md:mb-s4 pointer-coarse:min-h-11"
    >
      <span aria-hidden="true">‹</span>
      {label}
    </Link>
  );
}

"use client";

import { Suspense, use } from "react";
import type { SidebarCounts } from "@/lib/domain/sidebar/service";

/** Resolves to null when the counts could not be read, which hides them. */
export type SidebarCountsPromise = Promise<SidebarCounts | null>;

type NavCountProps = { counts: SidebarCountsPromise; countKey?: keyof SidebarCounts };

/** The number beside a link. The link never waits for it. */
export function NavCount({ counts, countKey }: NavCountProps) {
  if (!countKey) return null;
  return (
    <Suspense fallback={null}>
      <Count counts={counts} countKey={countKey} />
    </Suspense>
  );
}

function Count({ counts, countKey }: Required<NavCountProps>) {
  const count = use(counts)?.[countKey];
  if (count === undefined) return null;
  const needsAttention = count > 0 && (countKey === "letGo" || countKey === "handovers");
  return <span className={`text-meta ${needsAttention ? "text-oxblood" : "text-ink-meta"}`}>{count}</span>;
}

"use client";

import { usePathname } from "next/navigation";
import { PageSkeleton } from "@/components/garderobe/page-skeleton";

/**
 * This file also wraps the pages nested under /trends. It picks their shape from
 * the path, because a second loading file below it would flash after this one.
 */
export default function TrendsLoading() {
  const pathname = usePathname();
  if (pathname === "/trends") return <PageSkeleton variant="grid" width="wide" grid="cards" />;
  if (pathname === "/trends/search") return <PageSkeleton variant="list" width="narrow" />;
  return <PageSkeleton variant="detail" width="narrow" />;
}

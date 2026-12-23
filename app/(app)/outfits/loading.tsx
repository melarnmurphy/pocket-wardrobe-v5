"use client";

import { usePathname } from "next/navigation";
import { PageSkeleton } from "@/components/garderobe/page-skeleton";

/**
 * This file also wraps the pages nested under /outfits. It picks their shape from
 * the path, because a second loading file below it would flash after this one.
 */
export default function OutfitsLoading() {
  const pathname = usePathname();
  return pathname === "/outfits" ? (
    <PageSkeleton variant="grid" width="full" grid="cards" />
  ) : (
    <PageSkeleton variant="detail" width="narrow" />
  );
}

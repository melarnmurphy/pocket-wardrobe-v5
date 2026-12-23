"use client";

import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import { NavCount, type SidebarCountsPromise } from "@/components/nav-count";
import {
  HANDOVERS,
  isActiveItem,
  LOOKS,
  MORE_ITEMS,
  RESALE,
  TODAY,
  WARDROBE,
  type NavItem
} from "@/components/nav-items";

const PRIMARY_ITEMS = [TODAY, WARDROBE, LOOKS, ...MORE_ITEMS];
const LOCAL_ITEMS = [RESALE, HANDOVERS];

function Row({ item, counts }: { item: NavItem; counts: SidebarCountsPromise }) {
  const active = isActiveItem(usePathname(), item);

  return (
    <Link
      href={item.href as Route}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-9 items-center justify-between rounded-control px-3 text-body pointer-coarse:min-h-11 ${
        active ? "bg-cream font-medium text-ink" : "text-slate hover:text-ink"
      }`}
    >
      {item.label}
      <NavCount counts={counts} countKey={item.countKey} />
    </Link>
  );
}

/** The links render at once, and only the numbers beside them stream in. */
export function SidebarNav({ counts }: { counts: SidebarCountsPromise }) {
  return (
    <nav aria-label="Garderobe">
      <div className="flex flex-col gap-[2px] px-3 pt-7">
        {PRIMARY_ITEMS.map((item) => (
          <Row key={item.href} item={item} counts={counts} />
        ))}
      </div>
      <div className="mx-3 mt-s20 flex flex-col gap-[2px] border-t border-line pt-s14">
        <p className="px-3 pb-s8 text-ink-meta label-caps">local threads</p>
        {LOCAL_ITEMS.map((item) => (
          <Row key={item.href} item={item} counts={counts} />
        ))}
      </div>
    </nav>
  );
}

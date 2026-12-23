"use client";

import { usePathname } from "next/navigation";
import { SectionTabs, type SectionTab } from "@/components/section-tabs";

const CLOSET_TABS: readonly SectionTab[] = [
  { label: "wardrobe", href: "/wardrobe" },
  { label: "outfits", href: "/wardrobe/outfits" },
  { label: "avatar", href: "/wardrobe/avatar" }
];

/** The first part of the wardrobe has its own header, so it shows no tabs. */
export function ClosetTabs() {
  const pathname = usePathname();
  const isInner = CLOSET_TABS.some((tab) => tab.href === pathname && tab.href !== "/wardrobe");
  return isInner ? <SectionTabs label="wardrobe sections" tabs={CLOSET_TABS} /> : null;
}

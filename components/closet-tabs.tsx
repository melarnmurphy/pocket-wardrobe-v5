"use client";

import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const CLOSET_TABS: ReadonlyArray<{ id: string; label: string; href: Route }> = [
  { id: "items", label: "wardrobe", href: "/wardrobe" },
  { id: "outfits", label: "outfits", href: "/wardrobe/outfits" },
  { id: "avatar", label: "avatar", href: "/wardrobe/avatar" }
];

/** Moves between the parts of the wardrobe. The first part has its own header, so it shows no tabs. */
export function ClosetTabs() {
  const pathname = usePathname();
  const currentId = closetActiveId(pathname);
  // The pressed tab is marked at once, before its page arrives.
  const [pressedId, setPressedId] = useState<string | null>(null);
  const activeId = pressedId ?? currentId;

  useEffect(() => {
    setPressedId(null);
  }, [pathname]);

  if (currentId === "items") {
    return null;
  }

  return (
    <nav aria-label="wardrobe sections" className="flex gap-s20 border-b border-line-section">
      {CLOSET_TABS.map((tab) => (
        <Link
          key={tab.id}
          href={tab.href}
          onClick={() => setPressedId(tab.id)}
          aria-current={activeId === tab.id ? "page" : undefined}
          className={`-mb-px flex min-h-11 items-center border-b text-body ${
            activeId === tab.id
              ? "border-ink font-medium text-ink"
              : "border-transparent text-slate hover:text-ink"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

function closetActiveId(pathname: string): string {
  if (pathname.startsWith("/wardrobe/avatar")) return "avatar";
  if (pathname.startsWith("/wardrobe/outfits")) return "outfits";
  return "items";
}

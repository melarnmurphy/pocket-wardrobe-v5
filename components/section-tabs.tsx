"use client";

import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export type SectionTab = { label: string; href: Route };

/** Moves between the pages of one part of the app. */
export function SectionTabs({ label, tabs }: { label: string; tabs: readonly SectionTab[] }) {
  const pathname = usePathname();
  // The pressed tab is marked at once, before its page arrives.
  const [pressed, setPressed] = useState<Route | null>(null);
  const active = pressed ?? tabs.find((tab) => tab.href === pathname)?.href;

  useEffect(() => {
    setPressed(null);
  }, [pathname]);

  return (
    <nav aria-label={label} className="flex gap-s20 border-b border-line-section max-md:-mt-s14">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          onClick={() => setPressed(tab.href)}
          aria-current={active === tab.href ? "page" : undefined}
          className={`-mb-px flex min-h-11 items-center border-b text-body ${
            active === tab.href ? "border-ink font-medium text-ink" : "border-transparent text-slate hover:text-ink"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

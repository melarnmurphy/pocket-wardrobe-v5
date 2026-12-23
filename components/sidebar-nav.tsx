"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, use } from "react";
import type { SidebarCounts } from "@/lib/domain/sidebar/service";

const PRIMARY_ITEMS = [
  { label: "today", href: "/today", countKey: null },
  { label: "wardrobe", href: "/wardrobe", countKey: "wardrobe" },
  { label: "looks", href: "/outfits", countKey: "looks" },
  { label: "calendar", href: "/calendar", countKey: null },
  { label: "trends", href: "/trends", countKey: null },
  { label: "wishlist", href: "/wishlist", countKey: "wishlist" },
  { label: "let go", href: "/wardrobe/let-go", countKey: "letGo" }
] as const;

const LOCAL_ITEMS = [
  { label: "resale", href: "/local/nearby", countKey: null },
  { label: "handovers", href: "/local/threads", countKey: "handovers" }
] as const;

function isActive(pathname: string, href: string, label: string) {
  if (label === "today") return pathname === "/today";
  if (label === "wardrobe") {
    if (pathname.startsWith("/wardrobe/let-go")) return false;
    return pathname === "/wardrobe" || pathname.startsWith("/wardrobe/");
  }
  if (label === "looks") {
    return pathname.startsWith("/outfits") || pathname.startsWith("/lookbook");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

type CountKey = keyof SidebarCounts;

/** Resolves to null when the counts could not be read, which hides them. */
export type SidebarCountsPromise = Promise<SidebarCounts | null>;

function Count({ counts, countKey }: { counts: SidebarCountsPromise; countKey: CountKey }) {
  const count = use(counts)?.[countKey];
  if (count === undefined) return null;
  const needsAttention = count > 0 && (countKey === "letGo" || countKey === "handovers");

  return (
    <span className="text-[11px]" style={{ color: needsAttention ? "var(--oxblood)" : "var(--stone)" }}>
      {count}
    </span>
  );
}

function Row({
  label,
  href,
  counts,
  countKey,
  onNavigate
}: {
  label: string;
  href: string;
  counts: SidebarCountsPromise;
  countKey: CountKey | null;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const active = isActive(pathname, href, label);

  return (
    <Link
      href={href as never}
      onClick={onNavigate}
      className="flex items-center justify-between rounded-[5px] px-3 py-[10px] text-[13.5px]"
      style={{
        background: active ? "var(--cream)" : "transparent",
        color: active ? "var(--ink)" : "var(--slate)",
        fontWeight: active ? 500 : 400
      }}
    >
      <span>{label}</span>
      {countKey ? (
        <Suspense fallback={null}>
          <Count counts={counts} countKey={countKey} />
        </Suspense>
      ) : null}
    </Link>
  );
}

/** The links render at once, and only the numbers beside them stream in. */
export function SidebarNav({ counts, onNavigate }: { counts: SidebarCountsPromise; onNavigate?: () => void }) {
  return (
    <>
      <div className="flex flex-col gap-[2px] px-3 pt-7">
        {PRIMARY_ITEMS.map((item) => (
          <Row
            key={item.label}
            label={item.label}
            href={item.href}
            counts={counts}
            countKey={item.countKey}
            onNavigate={onNavigate}
          />
        ))}
      </div>
      <div className="mx-3 mt-[22px] flex flex-col gap-[2px] border-t pt-4" style={{ borderColor: "rgba(30,26,23,.11)" }}>
        <p className="px-3 pb-[10px] text-[8px] font-semibold uppercase tracking-[.18em]" style={{ color: "var(--stone)" }}>
          local threads
        </p>
        {LOCAL_ITEMS.map((item) => (
          <Row
            key={item.label}
            label={item.label}
            href={item.href}
            counts={counts}
            countKey={item.countKey}
            onNavigate={onNavigate}
          />
        ))}
      </div>
    </>
  );
}

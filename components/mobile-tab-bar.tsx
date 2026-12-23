"use client";

import { CircleUserRound, Layers, Shirt, Store, Sun, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import { Suspense, use, useState } from "react";
import { AccountLinks, describeAccount, type ShellAccount } from "@/components/account-links";
import { BottomSheet, SheetAction } from "@/components/garderobe";
import { NavCount, type SidebarCountsPromise } from "@/components/nav-count";
import {
  HANDOVERS,
  isActiveItem,
  LOOKS,
  MORE_ITEMS,
  RESALE,
  showsTabBar,
  TODAY,
  WARDROBE,
  type NavItem
} from "@/components/nav-items";

const TABS: { item: NavItem; icon: LucideIcon }[] = [
  { item: TODAY, icon: Sun },
  { item: WARDROBE, icon: Shirt },
  { item: LOOKS, icon: Layers },
  { item: RESALE, icon: Store }
];

const TAB = "flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-s4 text-meta focus-visible:-outline-offset-2";
const look = (active: boolean) => (active ? "font-medium text-oxblood" : "text-slate");

/** The five places a phone moves between. A wide screen has the sidebar instead. */
export function MobileTabBar({ counts, account }: { counts: SidebarCountsPromise; account: Promise<ShellAccount> }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  if (!showsTabBar(pathname)) return null;

  const activeTab = TABS.find(({ item }) => isActiveItem(pathname, item) || (item === RESALE && isActiveItem(pathname, HANDOVERS)));

  return (
    <>
      <nav
        aria-label="Garderobe"
        // globals.css reads this attribute, so that anything pinned to the foot of the screen sits above the bar.
        data-tab-bar
        className="fixed inset-x-0 bottom-0 z-50 flex border-t border-line-section bg-paper-warm pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {TABS.map(({ item, icon: Icon }) => (
          <Link
            key={item.href}
            href={item.href as Route}
            aria-current={activeTab?.item === item ? "page" : undefined}
            className={`${TAB} ${look(activeTab?.item === item)}`}
          >
            <span className="relative">
              <Icon size={20} strokeWidth={1.5} aria-hidden="true" />
              {item === RESALE ? (
                <Suspense fallback={null}>
                  <WaitingDot counts={counts} />
                </Suspense>
              ) : null}
            </span>
            {item.label}
          </Link>
        ))}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className={`${TAB} ${look(!activeTab)}`}
        >
          <CircleUserRound size={20} strokeWidth={1.5} aria-hidden="true" />
          me
        </button>
      </nav>
      {open ? (
        <Suspense fallback={null}>
          <MeSheet counts={counts} account={account} onClose={close} />
        </Suspense>
      ) : null}
    </>
  );
}

/** Says that a handover needs an answer, without a number to read at this size. */
function WaitingDot({ counts }: { counts: SidebarCountsPromise }) {
  if (!use(counts)?.handovers) return null;
  return (
    <span className="absolute -right-1.5 -top-0.5 size-2 rounded-full bg-oxblood">
      <span className="sr-only">a handover needs you, </span>
    </span>
  );
}

function MeSheet({
  counts,
  account,
  onClose
}: {
  counts: SidebarCountsPromise;
  account: Promise<ShellAccount>;
  onClose: () => void;
}) {
  const person = use(account);

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={person.displayName?.trim().toLowerCase() || person.email}
      description={describeAccount(person)}
    >
      {MORE_ITEMS.map((item) => (
        <Link key={item.href} href={item.href as Route} onClick={onClose} className="block">
          <SheetAction as="span">
            <span className="flex items-baseline gap-s8">
              {item.label}
              <NavCount counts={counts} countKey={item.countKey} />
            </span>
          </SheetAction>
        </Link>
      ))}
      <AccountLinks isAdmin={person.isAdmin} onNavigate={onClose} />
    </BottomSheet>
  );
}

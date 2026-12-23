import { Suspense } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { getOptionalUser } from "@/lib/auth";
import { isCurrentUserAdmin } from "@/lib/admin";
import { getAccountProfile } from "@/lib/domain/account/service";
import { getUserEntitlements } from "@/lib/domain/entitlements/service";
import { getSidebarCounts } from "@/lib/domain/sidebar/service";
import { GarderobeMark } from "@/components/garderobe-mark";
import { SidebarNav } from "@/components/sidebar-nav";
import type { SidebarCountsPromise } from "@/components/nav-count";
import { AtelierMenu } from "@/components/atelier-menu";
import { NotificationsBell } from "@/components/notifications-bell";
import { NotificationsProvider } from "@/components/notifications-provider";
import { CommandPalette } from "@/components/command-palette";
import { MobileTabBar } from "@/components/mobile-tab-bar";
import type { ShellAccount } from "@/components/account-links";
import { PillLink } from "@/components/garderobe";

/**
 * w3a and every other desktop screen in Garderobe Web.dc.html share a
 * 232px left sidebar. Auth is a local JWT check, so the shell and its links
 * render at once. Only the counts and the account details stream in.
 */
export async function AtelierShell({ children }: { children: React.ReactNode }) {
  const user = await getOptionalUser();

  if (!user) {
    return (
      <div className="flex min-h-dvh flex-col bg-cream">
        <header className="flex items-center justify-between gap-s14 border-b border-line px-s20 py-s8 md:px-s46">
          <div className="flex items-center gap-s32">
            <Wordmark href="/" />
            <nav aria-label="Garderobe" className="hidden items-center gap-s20 text-body md:flex">
              <Link href="/how-it-works" className="text-slate hover:text-ink">
                how it works
              </Link>
              <Link href="/nearby" className="text-slate hover:text-ink">
                resale
              </Link>
              <Link href="/pricing" className="text-slate hover:text-ink">
                pricing
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-s14">
            <Link href="/sign-in?next=%2Fwardrobe" className="flex min-h-11 items-center text-body font-medium text-ink">
              sign in
            </Link>
            <PillLink href="/sign-up?next=%2Fonboarding" size="compact" fullWidth={false} className="max-md:px-s14!">
              start<span className="max-md:hidden">your wardrobe</span>
            </PillLink>
          </div>
        </header>
        <div className="flex-1">{children}</div>
      </div>
    );
  }

  // Started once and shared by the sidebar and the phone's tab bar.
  const counts = getSidebarCounts().catch(() => null);
  const account = loadAccount(user);

  return (
    <NotificationsProvider>
      <div className="flex min-h-dvh flex-col bg-cream md:flex-row">
        <aside className="hidden w-[232px] flex-none border-r border-line-section md:sticky md:top-0 md:z-30 md:flex md:h-dvh md:self-start">
          <SignedInSidebar counts={counts} account={account} />
        </aside>

        <header className="flex h-14 items-center justify-between border-b border-line-section bg-paper-warm pl-s20 pr-s8 md:hidden">
          <Wordmark href="/wardrobe" />
          <div className="flex items-center">
            <CommandPalette />
            <NotificationsBell />
          </div>
        </header>

        <div className="min-w-0 flex-1 max-md:pb-(--dock)">{children}</div>
        <MobileTabBar counts={counts} account={account} />
      </div>
    </NotificationsProvider>
  );
}

function Wordmark({ href }: { href: "/" | "/wardrobe" }) {
  return (
    <Link href={href} className="flex min-h-11 items-center gap-2.5" aria-label="Garderobe">
      <GarderobeMark />
      <span className="text-base text-ink">garderobe</span>
    </Link>
  );
}

function SignedInSidebar({ counts, account }: { counts: SidebarCountsPromise; account: Promise<ShellAccount> }) {
  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-paper-warm py-s20">
      <div className="flex items-center justify-between pl-s20 pr-s8">
        <Wordmark href="/wardrobe" />
        <div className="flex items-center gap-1">
          <CommandPalette shortcut />
          <NotificationsBell />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <SidebarNav counts={counts} />
      </div>

      <div className="shrink-0 px-s20 pb-s20">
        <PillLink href="/wardrobe?create=1" size="compact">
          add pieces
        </PillLink>
      </div>

      <div className="flex h-8 shrink-0 items-center gap-2.5 px-s20">
        <Suspense fallback={null}>
          <AccountDetails account={account} />
        </Suspense>
      </div>
    </div>
  );
}

async function loadAccount(user: User): Promise<ShellAccount> {
  const [isAdmin, profile, entitlements] = await Promise.all([
    isCurrentUserAdmin().catch(() => false),
    getAccountProfile().catch(() => null),
    getUserEntitlements().catch(() => null)
  ]);
  return {
    email: user.email ?? "",
    displayName: profile?.display_name ?? null,
    planTier: entitlements?.plan_tier ?? "free",
    isAdmin
  };
}

async function AccountDetails({ account }: { account: Promise<ShellAccount> }) {
  const person = await account;

  return (
    <>
      <span className="flex-1 truncate text-meta text-slate">
        {person.displayName?.trim().toLowerCase() || person.email}
      </span>
      <AtelierMenu account={person} />
    </>
  );
}

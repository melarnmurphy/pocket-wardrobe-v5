"use client";

import Link from "next/link";
import type { Route } from "next";
import { SheetAction } from "@/components/garderobe";
import { signOutAction } from "@/app/auth/actions";
import type { PlanTier } from "@/lib/domain/entitlements";

export type ShellAccount = {
  email: string;
  displayName: string | null;
  planTier: PlanTier;
  isAdmin: boolean;
};

const PLAN_LABEL: Record<PlanTier, string> = { free: "free plan", pro: "pro plan", premium: "premium plan" };

export function describeAccount({ email, displayName, planTier }: ShellAccount): string {
  return [displayName?.trim() ? email : null, PLAN_LABEL[planTier]].filter(Boolean).join(" · ");
}

/** Settings, administration and signing out. The sidebar menu and the phone's "me" sheet share it. */
export function AccountLinks({ isAdmin, onNavigate }: { isAdmin: boolean; onNavigate: () => void }) {
  const links = [
    { label: "account settings", href: "/account" },
    { label: "style rules", href: "/style-rules" },
    ...(isAdmin
      ? [
          { label: "reports", href: "/admin/reports" },
          { label: "plans and access", href: "/admin/entitlements" }
        ]
      : [])
  ];

  return (
    <>
      {links.map((link) => (
        <Link key={link.href} href={link.href as Route} onClick={onNavigate} className="block">
          <SheetAction as="span">{link.label}</SheetAction>
        </Link>
      ))}
      <form action={signOutAction}>
        <button type="submit" className="block w-full">
          <SheetAction as="span" destructive last>
            sign out
          </SheetAction>
        </button>
      </form>
    </>
  );
}

"use client";

import { Ellipsis } from "lucide-react";
import { useState } from "react";
import { AccountLinks, describeAccount, type ShellAccount } from "@/components/account-links";
import { SidePanel } from "@/components/garderobe";

/** The account menu at the foot of the sidebar. */
export function AtelierMenu({ account }: { account: ShellAccount }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="account menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        className="-mr-s8 flex size-8 shrink-0 items-center justify-center rounded-full text-ink-meta hover:text-ink pointer-coarse:size-11"
      >
        <Ellipsis size={16} strokeWidth={1.5} aria-hidden="true" />
      </button>
      <SidePanel
        open={open}
        onClose={close}
        title={account.displayName?.trim().toLowerCase() || account.email}
        description={describeAccount(account)}
      >
        <AccountLinks isAdmin={account.isAdmin} onNavigate={close} />
      </SidePanel>
    </>
  );
}

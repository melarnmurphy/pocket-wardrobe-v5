"use client";

import { useState } from "react";
import { PillButton } from "@/components/garderobe";
import { SignOutDialog } from "@/components/garderobe/account/sign-out-dialog";

export function SignOutRow() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <PillButton type="button" size="compact" variant="secondary" fullWidth={false} onClick={() => setOpen(true)}>
        sign out
      </PillButton>
      <SignOutDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

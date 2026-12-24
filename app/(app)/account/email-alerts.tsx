"use client";

import { useState, useTransition } from "react";
import { HairlineListRow, Toggle } from "@/components/garderobe";
import { PageSection } from "@/components/garderobe/templates";
import { showAppToast } from "@/lib/ui/app-toast";
import { setEmailAlertsAction } from "./actions";

/** Saves as it is pressed. A switch that could not be saved goes back. */
export function EmailAlerts({ enabled }: { enabled: boolean }) {
  const [isOn, setIsOn] = useState(enabled);
  const [, startTransition] = useTransition();

  function change(next: boolean) {
    setIsOn(next);
    startTransition(async () => {
      const result = await setEmailAlertsAction(next);
      if (result.status === "success") return;
      setIsOn(!next);
      showAppToast({ tone: "error", message: result.message });
    });
  }

  return (
    <PageSection title="email alerts">
      <HairlineListRow
        last
        title="messages, offers and handovers"
        meta="We email you only when you have not seen it in Garderobe first."
        trailing={<Toggle label="email me about messages, offers and handovers" checked={isOn} onChange={change} />}
      />
    </PageSection>
  );
}

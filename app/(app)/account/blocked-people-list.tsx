"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { HairlineListRow, PillButton } from "@/components/garderobe";
import { PageSection } from "@/components/garderobe/templates";
import { unblockPersonAction } from "@/app/account/actions";
import type { BlockedPerson } from "@/lib/backend/schemas";
import { showAppToast } from "@/lib/ui/app-toast";

const NAMELESS = "a Garderobe user";

/** `people` is null when the list could not be loaded, which is not the same as nobody being blocked. */
export function BlockedPeopleList({ people }: { people: BlockedPerson[] | null }) {
  return (
    <PageSection title={people?.length ? `blocked · ${people.length}` : "blocked"}>
      {people === null ? (
        <p className="text-body text-slate">
          We could not load the people you have blocked just now. They are still blocked. Try again shortly.
        </p>
      ) : people.length === 0 ? (
        <p className="text-body text-slate">You haven&apos;t blocked anyone.</p>
      ) : (
        people.map((person, index) => (
          <HairlineListRow
            key={person.user_id}
            title={person.local_name || NAMELESS}
            trailing={<UnblockButton person={person} />}
            last={index === people.length - 1}
          />
        ))
      )}
    </PageSection>
  );
}

function UnblockButton({ person }: { person: BlockedPerson }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const name = person.local_name || NAMELESS;

  async function unblock() {
    setIsPending(true);
    const result = await unblockPersonAction(person.user_id);
    setIsPending(false);
    if (result.status === "error") {
      showAppToast({ tone: "error", message: result.message });
      return;
    }
    showAppToast({ tone: "success", message: `${name} is unblocked.` });
    router.refresh();
  }

  return (
    <PillButton
      type="button"
      size="compact"
      variant="secondary"
      fullWidth={false}
      aria-label={`unblock ${name}`}
      pending={isPending}
      pendingLabel="unblocking"
      onClick={unblock}
    >
      unblock
    </PillButton>
  );
}

"use client";

import { useSearchParams } from "next/navigation";
import { EmptyState, PageHeader, PillButton } from "@/components/garderobe";
import { CardGrid, ListPage } from "@/components/garderobe/templates";
import { LookbookEntryCard } from "@/components/lookbook-entry-card";
import { LookbookEntryForm } from "@/components/lookbook-entry-form";
import { LookbookEntryPanel, type LookbookEntryActions } from "@/components/lookbook-entry-panel";
import type { LookbookListItem, WardrobeLookupItem } from "@/lib/domain/lookbook/service";
import type { FormAction } from "@/lib/ui/use-toasted-action";

/**
 * The address says what is open, as ?create=1 or ?entry=<id>, so a reference can
 * be linked to. The History API changes it without asking the server for the page again.
 */
function setOpenInAddress(open: { create?: true; entry?: string } | null) {
  const params = new URLSearchParams(window.location.search);
  params.delete("create");
  params.delete("entry");
  if (open?.create) params.set("create", "1");
  if (open?.entry) params.set("entry", open.entry);
  const query = params.toString();
  window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
}

/** The lookbook: a board of references, with one open beside it at a time. */
export function LookbookBoard({
  entries,
  garments,
  createEntryAction,
  entryActions
}: {
  entries: LookbookListItem[];
  garments: WardrobeLookupItem[];
  createEntryAction: FormAction;
  entryActions: LookbookEntryActions;
}) {
  const searchParams = useSearchParams();
  const activeEntry = entries.find((entry) => entry.id === searchParams.get("entry"));
  const isCreating = searchParams.get("create") === "1" && !activeEntry;
  const linkedCount = entries.reduce((total, entry) => total + entry.items.length, 0);
  const openForm = () => setOpenInAddress({ create: true });
  const close = () => setOpenInAddress(null);

  return (
    <ListPage
      header={
        <PageHeader
          title="lookbook"
          summary={
            entries.length
              ? `${entries.length} reference${entries.length === 1 ? "" : "s"} · ${linkedCount} piece${linkedCount === 1 ? "" : "s"} linked`
              : "References and pieces you want, kept apart from what you own."
          }
          actions={
            entries.length ? (
              <PillButton type="button" size="compact" fullWidth={false} onClick={openForm}>
                save a reference
              </PillButton>
            ) : undefined
          }
        />
      }
    >
      {entries.length ? (
        <CardGrid>
          {entries.map((entry) => (
            <LookbookEntryCard key={entry.id} entry={entry} onOpen={() => setOpenInAddress({ entry: entry.id })} />
          ))}
        </CardGrid>
      ) : (
        <EmptyState
          title="no references saved yet"
          description="Save a look you like, then link the pieces you own and note the ones you are missing."
          action={
            <PillButton type="button" fullWidth={false} onClick={openForm}>
              save a reference
            </PillButton>
          }
        />
      )}

      <LookbookEntryForm open={isCreating} onClose={close} action={createEntryAction} />
      {activeEntry ? (
        <LookbookEntryPanel
          key={activeEntry.id}
          entry={activeEntry}
          garments={garments}
          onClose={close}
          {...entryActions}
        />
      ) : null}
    </ListPage>
  );
}

import { AuthenticationError } from "@/lib/auth";
import { AuthRequiredCard } from "@/components/auth-required-card";
import { LookbookBoard } from "@/components/lookbook-board";
import { listLookbookEntries, listWardrobeOptionsForLookbook } from "@/lib/domain/lookbook/service";
import {
  createLookbookEntryFormAction,
  createLookbookItemFormAction,
  deleteLookbookEntryFormAction,
  deleteLookbookItemFormAction,
  updateLookbookEntryFormAction,
  updateLookbookItemFormAction
} from "@/app/lookbook/actions";

export default async function LookbookPage() {
  try {
    const [entries, garments] = await Promise.all([listLookbookEntries(), listWardrobeOptionsForLookbook()]);

    return (
      <LookbookBoard
        entries={entries}
        garments={garments}
        createEntryAction={createLookbookEntryFormAction}
        entryActions={{
          updateEntryAction: updateLookbookEntryFormAction,
          deleteEntryAction: deleteLookbookEntryFormAction,
          createItemAction: createLookbookItemFormAction,
          updateItemAction: updateLookbookItemFormAction,
          deleteItemAction: deleteLookbookItemFormAction
        }}
      />
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return (
        <AuthRequiredCard
          next="/lookbook"
          title="sign in to see your lookbook"
          description="Your references are private to you. Sign in and you will come straight back here."
        />
      );
    }

    throw error;
  }
}

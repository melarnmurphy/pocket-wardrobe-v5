"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Chip, PageHeader } from "@/components/garderobe";
import { ReceiptMatchSheet } from "@/components/garderobe/wardrobe/receipt-match-sheet";
import { DraftRow } from "@/components/wardrobe/review/draft-row";
import { useDraftEdits } from "@/components/wardrobe/review/use-draft-edits";
import type { PendingDraft } from "@/lib/domain/ingestion/service";
import { groupDraftsByImport, toAcceptedDraft } from "@/lib/domain/wardrobe/draft-review";
import { showAppToast } from "@/lib/ui/app-toast";
import { acceptDraftAction, rejectDraftAction, resolveReceiptMatchAction, type DraftActionResult } from "./actions";

const GROUP_TITLES = { latest: "your newest import", earlier: "waiting from before" };
const NOT_REACHED = "We could not reach Garderobe. This piece is still here, so try again.";

/** Pieces read from links and receipts, each of which is added or left out on its own. */
export default function DraftReviewList({
  drafts,
  initialLatestBatchOnly = false,
  headingLevel = "h1"
}: {
  drafts: PendingDraft[];
  initialLatestBatchOnly?: boolean;
  headingLevel?: "h1" | "h2";
}) {
  const router = useRouter();
  const { editFor, change } = useDraftEdits();
  const [handledIds, setHandledIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [running, setRunning] = useState<{ id: string; what: "accept" | "reject" } | null>(null);
  const [onlyLatest, setOnlyLatest] = useState(initialLatestBatchOnly);
  const [matchingId, setMatchingId] = useState<string | null>(null);
  const [match, setMatch] = useState<{ pending: boolean; error: string | null }>({ pending: false, error: null });

  const remaining = drafts.filter((draft) => !handledIds.includes(draft.id));
  const groups = groupDraftsByImport(remaining);
  const matching = remaining.find((draft) => draft.id === matchingId);
  const isFinished = handledIds.length > 0 && remaining.length === 0;

  useEffect(() => {
    if (isFinished) router.push("/wardrobe");
  }, [isFinished, router]);

  const handled = (id: string) => setHandledIds((current) => [...current, id]);

  const finish = async (id: string, what: "accept" | "reject", action: () => Promise<DraftActionResult>) => {
    setRunning({ id, what });
    const result = await action().catch((): DraftActionResult => ({ status: "error", message: NOT_REACHED }));
    setRunning((current) => (current?.id === id ? null : current));
    setErrors((current) => ({ ...current, [id]: result.status === "error" ? result.message : "" }));
    if (result.status === "error") return;
    handled(id);
    if (what === "accept") showAppToast({ message: "Added to your wardrobe.", tone: "success" });
  };

  const resolveMatch = async (draft: PendingDraft, garmentId: string | null) => {
    setMatch({ pending: true, error: null });
    const result = await resolveReceiptMatchAction(draft.id, garmentId).catch(
      (): DraftActionResult => ({ status: "error", message: NOT_REACHED })
    );
    setMatch({ pending: false, error: result.status === "error" ? result.message : null });
    if (result.status === "error") return;
    handled(draft.id);
    setMatchingId(null);
  };

  const toggleLatest = () => {
    const next = !onlyLatest;
    setOnlyLatest(next);
    // The address changes without a new page load, so nothing on the page moves.
    window.history.replaceState(null, "", next ? "?latest=1" : window.location.pathname);
  };

  if (!remaining.length) return null;

  return (
    <div className={headingLevel === "h2" ? "pt-s64" : ""}>
      <PageHeader
        as={headingLevel}
        title="check these pieces"
        summary={`${remaining.length === 1 ? "1 piece is" : `${remaining.length} pieces are`} waiting. Correct anything that is wrong before you add it.`}
        back={headingLevel === "h1" ? { href: "/wardrobe", label: "wardrobe" } : undefined}
        actions={
          groups.length > 1 ? (
            <Chip type="button" pressed={onlyLatest} onClick={toggleLatest}>
              newest import only
            </Chip>
          ) : undefined
        }
      />

      {(onlyLatest ? groups.slice(0, 1) : groups).map((group) => (
        <section key={group.key} aria-label={GROUP_TITLES[group.key]} className="max-w-reading pt-s32">
          {groups.length > 1 ? <h2 className="pb-s20 text-section text-ink">{GROUP_TITLES[group.key]}</h2> : null}
          {group.drafts.map((draft) => (
            <DraftRow
              key={draft.id}
              draft={draft}
              edit={editFor(draft)}
              onChange={(field, value) => change(draft, field, value)}
              running={running?.id === draft.id ? running.what : null}
              error={errors[draft.id]}
              onAccept={() => finish(draft.id, "accept", () => acceptDraftAction(toAcceptedDraft(draft.id, editFor(draft))))}
              onReject={() => finish(draft.id, "reject", () => rejectDraftAction(draft.id))}
              onMatchPrice={() => {
                setMatch({ pending: false, error: null });
                setMatchingId(draft.id);
              }}
            />
          ))}
        </section>
      ))}

      {matching ? (
        <ReceiptMatchSheet
          open
          candidates={matching.payload.price_match_candidates ?? []}
          pending={match.pending}
          error={match.error}
          onClose={() => setMatchingId(null)}
          onResolve={(garmentId) => void resolveMatch(matching, garmentId)}
        />
      ) : null}
    </div>
  );
}

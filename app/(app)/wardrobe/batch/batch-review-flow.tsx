"use client";

import { useState, type ReactNode } from "react";
import { CutoutTile, EmptyState, FieldError, PageHeader, PillButton, PillLink, Tag } from "@/components/garderobe";
import { CardGrid } from "@/components/garderobe/templates";
import { FailedPhotos, type FailedPhoto } from "@/components/wardrobe/review/failed-photos";
import { PieceQuestion } from "@/components/wardrobe/review/piece-question";
import { useAddDrafts } from "@/components/wardrobe/review/use-add-drafts";
import { useBatchProgress } from "@/components/wardrobe/review/use-batch-progress";
import { useDraftEdits } from "@/components/wardrobe/review/use-draft-edits";
import type { PendingDraft } from "@/lib/domain/ingestion/service";
import { needsChecking } from "@/lib/domain/wardrobe/draft-review";
import { isCentredCategory } from "@/lib/domain/wardrobe/piece";

/**
 * Follows a batch of photos from reading, through checking, to the wardrobe. The pieces
 * keep their places in one grid the whole way.
 */
export default function BatchReviewFlow({
  drafts: waiting,
  batchId,
  errorMessage,
  processing = false,
  doneCount = waiting.length,
  totalCount = waiting.length,
  failedItems = [],
  whenEmpty
}: {
  drafts: PendingDraft[];
  batchId: string;
  errorMessage?: string | null;
  processing?: boolean;
  doneCount?: number;
  totalCount?: number;
  failedItems?: FailedPhoto[];
  /** Shown when there was nothing to check. */
  whenEmpty?: ReactNode;
}) {
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const { editFor, change } = useDraftEdits();
  const { batch, status, error, addAll } = useAddDrafts(editFor);
  useBatchProgress(batchId, processing, doneCount);

  const drafts = batch ?? waiting;
  const toCheck = drafts.filter(needsChecking);
  const checking = toCheck.find((draft) => draft.id === checkingId);
  const pieces = drafts.length === 1 ? "1 piece" : `${drafts.length} pieces`;

  if (status === "done") {
    return (
      <EmptyState
        as="h1"
        title={drafts.length === 1 ? "it is in your wardrobe" : `all ${drafts.length} are in your wardrobe`}
        description="Log a wear the next time you have one on, and its cost per wear starts to fall."
        action={
          <PillLink href="/wardrobe" fullWidth={false}>
            see your wardrobe
          </PillLink>
        }
      />
    );
  }

  if (checking) {
    const index = toCheck.indexOf(checking);
    const next = toCheck[index + 1];
    return (
      <PieceQuestion
        key={checking.id}
        draft={checking}
        edit={editFor(checking)}
        onChange={(field, value) => change(checking, field, value)}
        position={{ current: index + 1, total: toCheck.length }}
        isLast={!next}
        isAdding={status === "adding"}
        error={error}
        onNext={() => (next ? setCheckingId(next.id) : void addAll(drafts))}
      />
    );
  }

  if (!drafts.length && !processing && !failedItems.length) {
    return whenEmpty === undefined ? <NothingToCheck /> : whenEmpty;
  }

  const unread = processing ? Math.max(totalCount - doneCount, 0) : 0;

  return (
    <>
      <PageHeader
        title={processing ? "reading your photos" : `we found ${pieces}`}
        summary={
          processing ? (
            <span aria-live="polite">
              {doneCount} of {totalCount} read. You can leave this page, and they carry on.
            </span>
          ) : toCheck.length ? (
            `${toCheck.length === 1 ? "One has a detail" : `${toCheck.length} have details`} we are not sure of.`
          ) : (
            "We are sure of every detail."
          )
        }
        back={{ href: "/wardrobe", label: "wardrobe" }}
        actions={
          processing ? undefined : (
            <PillLink href="/wardrobe/batch/new" size="compact" variant="secondary" fullWidth={false}>
              add more photos
            </PillLink>
          )
        }
      />

      <div className="flex flex-col gap-s32 pt-s20 md:pt-s32">
        {errorMessage ? (
          <FieldError>Some photos could not be read. The pieces we did find are still here.</FieldError>
        ) : null}
        <FailedPhotos batchId={batchId} photos={failedItems} />

        <CardGrid>
          {drafts.map((draft) => (
            <DraftTile
              key={draft.id}
              draft={draft}
              name={editFor(draft).title}
              onCheck={!processing && needsChecking(draft) ? () => setCheckingId(draft.id) : undefined}
            />
          ))}
          {Array.from({ length: unread }, (_, index) => (
            <div key={`unread-${index}`} aria-hidden="true">
              <div className="aspect-[.78] rounded-tile border border-dashed border-line-control" />
              {/* The name takes this line when the piece arrives. */}
              <div className="h-7" />
            </div>
          ))}
        </CardGrid>
      </div>

      {processing || !drafts.length ? null : (
        <div className="sticky bottom-0 -mx-s20 mt-s32 flex flex-col gap-s8 border-t border-line-section bg-paper-warm px-s20 pb-[max(14px,env(safe-area-inset-bottom))] pt-s14 md:mx-0 md:flex-row md:items-center md:justify-end md:bg-cream md:px-0">
          {error ? (
            <div className="md:mr-auto">
              <FieldError>{error}</FieldError>
            </div>
          ) : null}
          {toCheck.length ? (
            <PillButton type="button" className="md:w-auto!" onClick={() => setCheckingId(toCheck[0].id)}>
              check {toCheck.length === 1 ? "1 piece" : `${toCheck.length} pieces`}
            </PillButton>
          ) : (
            <PillButton
              type="button"
              className="md:w-auto!"
              pending={status === "adding"}
              pendingLabel="adding"
              onClick={() => void addAll(drafts)}
            >
              add {pieces}
            </PillButton>
          )}
        </div>
      )}
    </>
  );
}

export function NothingToCheck() {
  return (
    <EmptyState
      as="h1"
      title="nothing to check"
      description="Pieces wait here after you add photos, links or receipts."
      action={
        <PillLink href="/wardrobe/batch/new" fullWidth={false}>
          add from photos
        </PillLink>
      }
    />
  );
}

function DraftTile({ draft, name, onCheck }: { draft: PendingDraft; name: string; onCheck?: () => void }) {
  const face = (
    <>
      <CutoutTile
        src={draft.preview_url}
        alt=""
        centre={isCentredCategory(draft.payload.category)}
        sizes="(min-width: 1024px) 25vw, 50vw"
      >
        {onCheck ? <Tag tone="question">check this</Tag> : null}
      </CutoutTile>
      <p className="truncate pt-s8 text-body text-ink">{name.toLowerCase() || "unnamed piece"}</p>
    </>
  );

  return onCheck ? (
    <button type="button" onClick={onCheck} className="block min-w-0 rounded-tile text-left">
      {face}
    </button>
  ) : (
    <div className="min-w-0">{face}</div>
  );
}

import { notFound } from "next/navigation";
import { AuthRequiredCard } from "@/components/auth-required-card";
import { ErrorState, PillLink } from "@/components/garderobe";
import { PageFrame } from "@/components/garderobe/templates";
import { AuthenticationError } from "@/lib/auth";
import { getPhotoBatch } from "@/lib/domain/ingestion/batch";
import { listPendingDrafts } from "@/lib/domain/ingestion/service";
import BatchReviewFlow from "../batch-review-flow";

/** Shows what was found in a batch of photos, while they are read and afterwards. */
export default async function BatchReviewPage({ params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const [batch, pending] = await Promise.all([getPhotoBatch(id), listPendingDrafts()]);
    if (!batch) notFound();

    const isReading = batch.status === "running";
    const foundNothing = !isReading && !batch.draft_ids.length && batch.error_message;

    return (
      <PageFrame>
        {foundNothing && !batch.failed_items.length ? (
          <ErrorState
            as="h1"
            title="we could not read these photos"
            description="They did upload, but nothing could be read from them. Check your connection, then choose them again. If it happens twice, try fewer photos."
            action={
              <PillLink href="/wardrobe/batch/new" fullWidth={false}>
                choose photos again
              </PillLink>
            }
          />
        ) : (
          <BatchReviewFlow
            drafts={pending.filter((draft) => batch.draft_ids.includes(draft.id))}
            batchId={batch.id}
            errorMessage={isReading ? null : batch.error_message}
            processing={isReading}
            doneCount={batch.done_count}
            totalCount={batch.total_count}
            failedItems={batch.failed_items}
          />
        )}
      </PageFrame>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return (
        <AuthRequiredCard
          next="/wardrobe"
          title="sign in to check your photos"
          description="Your photos are private to you."
        />
      );
    }
    throw error;
  }
}

import { redirect } from "next/navigation";
import { PageFrame } from "@/components/garderobe/templates";
import { getOptionalUser } from "@/lib/auth";
import { listPendingDrafts } from "@/lib/domain/ingestion/service";
import BatchReviewFlow from "../batch/batch-review-flow";
import DraftReviewList from "./draft-review-list";

const PHOTO_SOURCES = new Set(["direct_upload", "outfit_decomposition"]);

/** Pieces that were read from photos, links or receipts, waiting to be checked. */
export default async function ReviewPage({
  searchParams
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getOptionalUser();
  if (!user) redirect("/");

  const [drafts, params] = await Promise.all([listPendingDrafts(), searchParams]);
  const fromPhotos = drafts.filter((draft) => PHOTO_SOURCES.has(draft.payload.source_type));
  const others = drafts.filter((draft) => !PHOTO_SOURCES.has(draft.payload.source_type));

  return (
    <PageFrame>
      {/* The photo review stays mounted when it runs out of drafts, so that it can finish. */}
      <BatchReviewFlow drafts={fromPhotos} batchId="review" {...(others.length ? { whenEmpty: null } : {})} />
      <DraftReviewList
        drafts={others}
        initialLatestBatchOnly={params?.latest === "1"}
        headingLevel={fromPhotos.length ? "h2" : "h1"}
      />
    </PageFrame>
  );
}

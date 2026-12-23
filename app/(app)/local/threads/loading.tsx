import { PageSkeleton } from "@/components/garderobe/page-skeleton";

/** This also stands in for a single thread, which is the same page with one open. */
export default function ThreadsLoading() {
  return <PageSkeleton variant="list" width="full" />;
}

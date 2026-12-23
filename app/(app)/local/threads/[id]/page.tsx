import type { Metadata } from "next";
import { getThread, listThreads } from "@/lib/backend";
import { describeLoadFailure } from "../../load-failure";
import { ThreadsScreen } from "../threads-screen";

export const metadata: Metadata = { title: "Threads · Garderobe" };

/** One conversation, beside the others. */
export default async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    const [detail, threads] = await Promise.all([getThread(id), listThreads()]);
    return <ThreadsScreen threads={threads} detail={detail} />;
  } catch (error) {
    return describeLoadFailure(error, {
      next: `/local/threads/${id}`,
      signedOutTitle: "sign in to see this conversation",
      what: "this conversation",
      goneTitle: "that conversation could not be found",
      goneDescription: "Only the two people in a conversation can open it."
    });
  }
}

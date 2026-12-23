import type { Metadata } from "next";
import { listThreads } from "@/lib/backend";
import { describeLoadFailure } from "../load-failure";
import { ThreadsScreen } from "./threads-screen";

export const metadata: Metadata = { title: "Threads · Garderobe" };

/** Every conversation about a piece, with nothing open yet. */
export default async function ThreadsPage() {
  try {
    return <ThreadsScreen threads={await listThreads()} detail={null} />;
  } catch (error) {
    return describeLoadFailure(error, {
      next: "/local/threads",
      signedOutTitle: "sign in to see your threads",
      what: "your threads"
    });
  }
}

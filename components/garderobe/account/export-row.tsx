"use client";

import { SheetAction } from "@/components/garderobe/bottom-sheet";
import { showAppToast } from "@/lib/ui/app-toast";

type DataExportRequest = {
  id: string;
  requestedAt: string;
  readyAt: string | null;
  status: "requested" | "ready";
};

type ExportRowProps = {
  requestAction: () => Promise<{ status: "success" | "error"; message: string | null }>;
  /**
   * Polls for the latest request's ready state. In production nothing
   * currently sets ready_at, since no export pipeline exists yet. This
   * checks once immediately after a request so the "export ready" toast
   * fires the moment a real export worker flips it, without a page reload.
   */
  checkAction: () => Promise<DataExportRequest | null>;
};

/** MODALS.md §5, "export started / export ready" toast. */
export function ExportRow({ requestAction, checkAction }: ExportRowProps) {
  async function handleRequest() {
    const result = await requestAction();

    if (result.status === "error") {
      showAppToast({ tone: "error", message: result.message ?? "Could not start your export." });
      return;
    }

    showAppToast({ tone: "success", message: result.message ?? "Export started." });

    const latest = await checkAction();
    if (latest?.readyAt) {
      showAppToast({ tone: "success", message: "Your export is ready to download." });
    }
  }

  return <SheetAction onClick={() => void handleRequest()}>export your data</SheetAction>;
}

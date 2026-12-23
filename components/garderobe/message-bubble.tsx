"use client";

import type { ReactNode } from "react";

export type MessageBubbleProps = {
  /** `system` is for a line that nobody wrote, such as a day or "maya left the thread". */
  from: "me" | "them" | "system";
  /** The other person's name. Spoken before their message, not shown. */
  senderName?: string;
  /** Already formatted, such as "6:04 pm". */
  sentAt?: string;
  status?: "sent" | "sending" | "failed";
  onRetry?: () => void;
  children: ReactNode;
};

/** One message in a thread. */
export function MessageBubble({ from, senderName, sentAt, status = "sent", onRetry, children }: MessageBubbleProps) {
  if (from === "system") {
    return <p className="mx-auto max-w-md py-s4 text-center text-meta text-ink-meta">{children}</p>;
  }

  const mine = from === "me";
  return (
    <div className={`flex max-w-[85%] flex-col gap-s4 md:max-w-[62%] ${mine ? "ml-auto items-end" : "items-start"}`}>
      <div
        className={[
          "whitespace-pre-wrap rounded-modal px-[15px] py-[11px] text-body [overflow-wrap:anywhere]",
          mine ? "rounded-br-[4px] bg-ink text-cream" : "rounded-bl-[4px] border border-line-section bg-white text-ink"
        ].join(" ")}
      >
        <span className="sr-only">{mine ? "you said: " : `${senderName ?? "they"} said: `}</span>
        {children}
      </div>
      {status === "failed" ? (
        <p role="alert" className="flex items-center gap-s8 text-meta text-danger">
          not sent
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-6 rounded-control font-medium underline underline-offset-4 pointer-coarse:min-h-11"
            >
              send again
            </button>
          ) : null}
        </p>
      ) : status === "sending" ? (
        <p className="text-meta text-ink-meta">sending</p>
      ) : sentAt ? (
        <p className="text-meta text-ink-meta">{sentAt}</p>
      ) : null}
    </div>
  );
}

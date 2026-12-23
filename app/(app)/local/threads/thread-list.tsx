"use client";

import Link from "next/link";
import type { Route } from "next";
import type { MouseEvent } from "react";
import { CutoutTile, HairlineListRow, Tag } from "@/components/garderobe";
import { personName } from "@/components/garderobe/local-threads/person";
import type { ThreadSummary } from "@/lib/backend/schemas";

type ThreadListProps = { threads: ThreadSummary[]; openId: string | null; onOpen: (threadId: string) => void };

const ENDED: Partial<Record<ThreadSummary["state"], string>> = {
  completed: "sold",
  blocked: "closed",
  declined: "closed",
  expired: "closed"
};

export function ThreadList({ threads, openId, onOpen }: ThreadListProps) {
  return (
    <ul>
      {threads.map((thread) => {
        const name = personName(thread.counterpart_name, thread.my_role === "buyer" ? "seller" : "buyer");
        const isOpen = thread.id === openId;
        const ended = ENDED[thread.state];
        const open = (event: MouseEvent) => {
          // A new tab or window still opens the real page.
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          onOpen(thread.id);
        };
        return (
          <li key={thread.id}>
            <Link
              href={`/local/threads/${thread.id}` as Route}
              prefetch={false}
              aria-current={isOpen ? "page" : undefined}
              onClick={open}
              className={`group/row block px-s20 focus-visible:-outline-offset-2 ${isOpen ? "bg-paper" : "hover:bg-paper"}`}
            >
              <HairlineListRow
                leading={<CutoutTile src={thread.listing_photo_url} alt="" dimmed={Boolean(ended)} sizes="52px" />}
                title={<span className={thread.unread_count ? "font-medium" : ""}>{name}</span>}
                meta={
                  <>
                    <span className="block truncate">{(thread.listing_title ?? "a piece").toLowerCase()}</span>
                    <span className={`block truncate ${thread.unread_count ? "text-ink" : ""}`}>
                      {thread.last_message_body || "an offer"}
                    </span>
                  </>
                }
                trailing={
                  thread.unread_count ? (
                    <Tag tone="attention">
                      {thread.unread_count}
                      <span className="sr-only"> unread</span>
                    </Tag>
                  ) : ended ? (
                    <Tag tone={thread.state === "completed" ? "positive" : "neutral"}>{ended}</Tag>
                  ) : null
                }
              />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

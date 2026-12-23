"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { ThreadDetail, ThreadSummary } from "@/lib/backend/schemas";
import { createClient } from "@/lib/supabase/client";
import type { ActionFailure, Conversation, ConversationChange, ConversationResult } from "../action-result";
import {
  changeConversationAction,
  listThreadsAction,
  markThreadReadAction,
  refreshConversationAction
} from "../actions";

export type Outgoing = {
  /** Also the idempotency key, so that sending it again can never make a second message. */
  localId: string;
  threadId: string;
  body: string;
  status: "sending" | "failed" | "sent";
  /** Known once the API has answered. */
  serverId: string | null;
};

type Gate = (action: () => Promise<ConversationResult>) => Promise<ConversationResult | null>;

/** Several messages often arrive together, such as an answer and a new plan. */
const SETTLE_MS = 120;
/** How often to look while the live connection is down. */
const FALLBACK_MS = 15_000;

/**
 * The person's threads, the open one and what they are sending. The API stays
 * the only source of truth: any message event refetches rather than patching.
 */
export function useThreads(initial: { threads: ThreadSummary[]; detail: ThreadDetail | null }, openId: string | null, gate: Gate) {
  const [threads, setThreads] = useState(initial.threads);
  const [details, setDetails] = useState<Record<string, ThreadDetail>>(() =>
    initial.detail ? { [initial.detail.thread.id]: initial.detail } : {}
  );
  const [failures, setFailures] = useState<Record<string, ActionFailure>>({});
  const [outgoing, setOutgoing] = useState<Outgoing[]>([]);

  const accept = useCallback((conversation: Conversation | null) => {
    if (!conversation) return;
    const { detail, threads: list } = conversation;
    setThreads(list);
    setDetails((current) => ({ ...current, [detail.thread.id]: detail }));
    setFailures(({ [detail.thread.id]: _cleared, ...rest }) => rest);
    const arrived = new Set(detail.messages.map((message) => message.id));
    setOutgoing((current) => current.filter((item) => !item.serverId || !arrived.has(item.serverId)));
  }, []);

  /** A failed background refetch leaves the thread as it was. */
  const refresh = useCallback(
    async (threadId: string): Promise<Conversation | null> => {
      const result = await refreshConversationAction(threadId).catch(() => null);
      if (result?.status === "success") {
        accept(result.conversation);
        return result.conversation;
      }
      const failure = result ?? {
        status: "error" as const,
        message: "This thread could not be reached.",
        code: "unavailable"
      };
      setFailures((current) => ({ ...current, [threadId]: failure }));
      return null;
    },
    [accept]
  );

  const refreshAll = useEffectEvent(async () => {
    if (openId) {
      await refresh(openId);
      return;
    }
    const result = await listThreadsAction().catch(() => null);
    if (result?.status === "success") setThreads(result.threads);
  });

  // Opening a thread shows what is known at once, then brings it up to date.
  const freshFromServer = useRef(initial.detail?.thread.id ?? null);
  useEffect(() => {
    if (!openId) return;
    if (freshFromServer.current === openId) {
      freshFromServer.current = null;
      return;
    }
    void refresh(openId);
  }, [openId, refresh]);

  useEffect(() => {
    const supabase = createClient();
    let settle: ReturnType<typeof setTimeout> | undefined;
    let connected = false;
    let dropped = false;
    const soon = () => {
      clearTimeout(settle);
      settle = setTimeout(() => void refreshAll(), SETTLE_MS);
    };

    // Row security limits this to the person's own conversations.
    const channel = supabase
      .channel("local-threads")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, soon)
      .subscribe((status) => {
        connected = status === "SUBSCRIBED";
        // Anything sent while the connection was down has no event to announce it.
        if (connected && dropped) soon();
        dropped = !connected;
      });

    const whenBack = () => {
      if (document.visibilityState === "visible") soon();
    };
    const fallback = setInterval(() => {
      if (!connected && document.visibilityState === "visible") soon();
    }, FALLBACK_MS);
    document.addEventListener("visibilitychange", whenBack);
    window.addEventListener("online", whenBack);

    return () => {
      clearTimeout(settle);
      clearInterval(fallback);
      document.removeEventListener("visibilitychange", whenBack);
      window.removeEventListener("online", whenBack);
      void supabase.removeChannel(channel);
    };
  }, []);

  // Reading. A thread counts as read once it is open in a window that can be seen.
  const unread = openId && details[openId] ? (threads.find((thread) => thread.id === openId)?.unread_count ?? 0) : 0;
  useEffect(() => {
    if (!openId || !unread) return;
    const read = () => {
      if (document.visibilityState !== "visible") return;
      setThreads((current) =>
        current.map((thread) => (thread.id === openId ? { ...thread, unread_count: 0 } : thread))
      );
      void markThreadReadAction(openId).catch(() => {});
    };
    read();
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, [openId, unread]);

  /** Makes one change and shows the thread as it stands afterwards. Null means the person stopped. */
  const change = async (threadId: string, request: ConversationChange): Promise<ConversationResult | null> => {
    const result = await gate(() => changeConversationAction(threadId, request));
    if (result) accept(result.conversation);
    return result;
  };

  const patch = (localId: string, next: Partial<Outgoing>) =>
    setOutgoing((current) => current.map((item) => (item.localId === localId ? { ...item, ...next } : item)));

  const drop = (localId: string) => setOutgoing((current) => current.filter((item) => item.localId !== localId));

  /** Resolves to a reason when the API refused the message for good, and "stopped" at the age question. */
  const deliver = async (item: Outgoing): Promise<"stopped" | null> => {
    try {
      const result = await change(item.threadId, { type: "send", body: item.body, idempotencyKey: item.localId });
      if (!result) {
        drop(item.localId);
        return "stopped";
      }
      if (result.status === "error") patch(item.localId, { status: "failed" });
      else if (result.conversation) drop(item.localId);
      else patch(item.localId, { status: "sent", serverId: result.createdId });
    } catch {
      patch(item.localId, { status: "failed" });
    }
    return null;
  };

  const send = (threadId: string, body: string) => {
    const item: Outgoing = {
      localId: crypto.randomUUID(),
      threadId,
      body,
      status: "sending",
      serverId: null
    };
    setOutgoing((current) => [...current, item]);
    return deliver(item);
  };

  /** The API knows the message by its key, so it sends back the first one if only the answer was lost. */
  const retry = (item: Outgoing) => {
    patch(item.localId, { status: "sending" });
    return deliver(item);
  };

  return {
    threads,
    detail: openId ? (details[openId] ?? null) : null,
    failure: openId ? (failures[openId] ?? null) : null,
    outgoing: outgoing.filter((item) => item.threadId === openId),
    refresh,
    change,
    send,
    retry
  };
}

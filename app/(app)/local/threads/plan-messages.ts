import type { ThreadMessage } from "@/lib/backend/schemas";

/**
 * Finds the message that a handover card belongs to. A thread keeps one message
 * for every time that was ever suggested, while the API sends only the plan that
 * stands and any change waiting for an answer. Following the messages in order
 * says which of them are still those two.
 */
export function findPlanMessages(messages: Pick<ThreadMessage, "id" | "kind" | "body">[]) {
  let plan: string | null = null;
  let change: string | null = null;
  let agreed = false;

  for (const { id, kind, body } of messages) {
    if (kind === "handover proposal") {
      if (agreed) change = id;
      else plan = id;
    } else if (kind === "system") {
      if (body === "handover agreed") {
        plan = change ?? plan;
        change = null;
        agreed = true;
      } else if (body === "handover declined" || body === "suggested change withdrawn") {
        change = null;
      } else if (body === "handover cancelled" || body === "no-show reported") {
        change = null;
        agreed = false;
      }
    }
  }
  return { plan, change };
}

import type { ThreadDetail, ThreadMessage, ThreadState } from "@/lib/backend/schemas";

/** The database writes short bodies, and each person reads them from their own side. */
const EVENTS: Record<string, [mine: string, theirs: (name: string) => string]> = {
  "offer accepted": ["you accepted the offer", (name) => `${name} accepted the offer`],
  "offer declined": ["you declined the offer", (name) => `${name} declined the offer`],
  "offer withdrawn": ["you withdrew your offer", (name) => `${name} withdrew their offer`],
  "handover agreed": ["you agreed to the handover", (name) => `${name} agreed to the handover`],
  "handover declined": ["you declined that time", (name) => `${name} declined that time`],
  "suggested change withdrawn": ["you took back the change you suggested", (name) => `${name} took back the change they suggested`],
  "handover cancelled": ["you cancelled the handover", (name) => `${name} cancelled the handover`],
  "handover confirmed": ["you confirmed the handover", (name) => `${name} confirmed the handover`],
  "handover completed": ["you confirmed the handover", (name) => `${name} confirmed the handover`],
  "no-show reported": ["you reported a missed handover", (name) => `${name} reported a missed handover`],
  "reservation released": ["you released the piece", (name) => `${name} released the piece`]
};

export function describeEvent(message: Pick<ThreadMessage, "body" | "is_mine">, name: string): string {
  const event = EVENTS[message.body];
  if (!event) return message.body;
  return message.is_mine ? event[0] : event[1](name);
}

export function describeOldPlan(message: Pick<ThreadMessage, "body" | "is_mine">, name: string): string {
  return `${message.is_mine ? "you" : name} suggested ${message.body}`;
}

/** Why a thread takes no more messages. A finished sale never reaches this. */
export function describeClosed(state: ThreadState): string {
  switch (state) {
    case "blocked":
      return "This conversation is closed. Neither of you can write in it.";
    case "declined":
      return "This listing has closed, so the conversation has closed too.";
    case "expired":
      return "This conversation went quiet and has closed. If the piece is still listed, you can start again from there.";
    default:
      return "This conversation is closed.";
  }
}

export type Standing = "held" | "held-elsewhere" | "available" | "closed";

/** Whether the piece is being kept for this conversation. */
export function standingOf({ thread, listing, handover }: ThreadDetail): Standing {
  if (thread.is_closed) return "closed";
  if (thread.can_release || handover?.state === "agreed") return "held";
  return listing.status === "live" ? "available" : "held-elsewhere";
}

/** The next thing for the two of them to do, or null when a card already says it. */
export function describeNextStep(detail: ThreadDetail, name: string): string | null {
  const { handover, thread } = detail;
  const planned = handover?.state === "proposed" || handover?.state === "agreed";
  switch (standingOf(detail)) {
    case "held": {
      if (planned) return null;
      const held = thread.my_role === "buyer" ? "The piece is still held for you." : `The piece is still held for ${name}.`;
      return handover?.state === "cancelled"
        ? `${held} Suggest another time when you are ready.`
        : `${held.replace("still ", "")} Next, agree on a time and a public place.`;
    }
    case "held-elsewhere":
      return thread.my_role === "buyer"
        ? "This piece is being held for someone else. It comes back if they change their mind."
        : "You are holding this piece for someone else.";
    default:
      return null;
  }
}

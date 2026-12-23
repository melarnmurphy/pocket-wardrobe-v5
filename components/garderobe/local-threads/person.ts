import type { SafetyRecord } from "./safety-gate";

type TrackRecord = {
  completed_handovers: number | null;
  no_shows: number | null;
  member_since: string | null;
};

/** What to call someone who has not chosen a local name. */
export function personName(name: string | null | undefined, role: "buyer" | "seller"): string {
  return name?.trim().toLowerCase() || `the ${role}`;
}

/** Handovers done and missed, in words. It leaves out whatever the API did not send. */
export function describeRecord({ completed_handovers: done, no_shows: missed, member_since: since }: TrackRecord): string {
  const year = since?.slice(0, 4);
  return [
    done === null ? null : done === 0 ? "no handovers yet" : `${done} ${done === 1 ? "handover" : "handovers"}`,
    missed ? `${missed} missed` : done ? "none missed" : null,
    year ? `joined ${year}` : null
  ]
    .filter(Boolean)
    .join(" · ");
}

export function toSafetyRecord(profile: {
  age_confirmed_at: string | null;
  age_declined_at: string | null;
  local_safety_brief_seen_at: string | null;
}): SafetyRecord {
  return {
    ageConfirmed: Boolean(profile.age_confirmed_at),
    ageDeclined: Boolean(profile.age_declined_at),
    briefSeen: Boolean(profile.local_safety_brief_seen_at)
  };
}

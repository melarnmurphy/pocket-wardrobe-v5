export const OTHER = "something else";
export const REASONS = [
  "fake or misleading",
  "inappropriate content",
  "unsafe or harassing behaviour",
  "spam",
  OTHER
] as const;

/** A report is stored as one line: the reason, then the note after a colon. */
export function composeReason(reason: string, note: string): string {
  if (!note) return reason;
  return reason === OTHER ? note : `${reason}: ${note}`;
}

/** Reads that line back. Anything that does not start with a known reason is a note of its own. */
export function readReason(stored: string): { reason: string; note: string | null } {
  const reason = REASONS.find((value) => stored === value || stored.startsWith(`${value}: `));
  if (!reason) return { reason: OTHER, note: stored };
  return { reason, note: stored.slice(reason.length + 2) || null };
}

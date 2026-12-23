/** Kept apart from actions.ts, because a "use server" file may export only async functions. */
export type ReportActionResult = { status: "success" | "error"; message: string };

/** Kept apart from actions.ts, because a "use server" file may export only async functions. */
export type AdminEntitlementActionState = {
  status: "idle" | "success" | "error";
  message: string | null;
};

export const adminEntitlementActionState: AdminEntitlementActionState = {
  status: "idle",
  message: null
};

export type AdminPasswordActionState = {
  status: "idle" | "success" | "error";
  message: string | null;
};

export const adminPasswordActionState: AdminPasswordActionState = {
  status: "idle",
  message: null
};

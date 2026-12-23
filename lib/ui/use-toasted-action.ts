"use client";

import { useActionState } from "react";
import { showAppToast } from "@/lib/ui/app-toast";
import { formActionState, type FormActionState } from "@/lib/ui/form-action-state";

export type FormAction = (state: FormActionState, formData: FormData) => Promise<FormActionState>;

/**
 * Runs a form action and reports a success as a toast. The toast comes from the
 * action rather than from an effect, because deleting something removes the
 * component that would have run the effect.
 */
export function useToastedAction(action: FormAction, fallbackMessage: string, onSuccess?: () => void) {
  return useActionState(async (previous: FormActionState, formData: FormData) => {
    const next = await action(previous, formData);
    if (next.status === "success") {
      showAppToast({ tone: "success", message: next.message || fallbackMessage });
      onSuccess?.();
    }
    return next;
  }, formActionState);
}

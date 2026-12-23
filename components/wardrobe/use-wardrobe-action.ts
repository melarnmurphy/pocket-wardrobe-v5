"use client";

import { startTransition, useActionState } from "react";
import type { FormEvent } from "react";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { wardrobeActionState, type WardrobeActionState } from "@/lib/domain/wardrobe/action-state";
import { showAppToast } from "@/lib/ui/app-toast";

/**
 * Runs a wardrobe action and hands every result to `onResult`. The result is handled here
 * rather than in an effect, because two failures in a row look the same to an effect and
 * a successful delete removes the component that would have run it.
 */
export function useWardrobeAction(
  action: WardrobeAction,
  onResult?: (result: WardrobeActionState) => void
) {
  const [state, dispatch, isPending] = useActionState(
    async (previous: WardrobeActionState, formData: FormData) => {
      const result = await action(previous, formData);
      onResult?.(result);
      return result;
    },
    wardrobeActionState
  );

  /** Runs the action from a press rather than from a form. */
  const run = (fields: Record<string, string | string[]>) => {
    const formData = new FormData();
    for (const [name, value] of Object.entries(fields)) {
      for (const item of [value].flat()) formData.append(name, item);
    }
    startTransition(() => dispatch(formData));
  };

  return { state, dispatch, run, isPending, error: failureMessage(state) };
}

/**
 * Submits a form without React's automatic reset, which would throw away what someone
 * typed when the save fails.
 */
export function submitTo(dispatch: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => dispatch(formData));
  };
}

export function failureMessage(state: WardrobeActionState): string | null {
  return state.status === "error" || state.status === "partial" || state.status === "blocked"
    ? state.message
    : null;
}

/** Says what happened, in the tone that fits the result. */
export function toastResult(result: WardrobeActionState, fallback: string) {
  if (result.status === "success" || result.status === "partial") {
    showAppToast({
      message: result.message || fallback,
      tone: result.status === "partial" ? "info" : "success"
    });
  } else if (result.status === "error" && result.message) {
    showAppToast({ message: result.message, tone: "error" });
  }
}

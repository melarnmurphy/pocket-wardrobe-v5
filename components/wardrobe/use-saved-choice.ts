"use client";

import { useOptimistic, useTransition } from "react";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { wardrobeActionState } from "@/lib/domain/wardrobe/action-state";
import { showAppToast } from "@/lib/ui/app-toast";

/**
 * Saves a choice as soon as it is made. The choice shows at once, and goes back to what is
 * saved when the save fails.
 */
export function useSavedChoice<Value>(saved: Value) {
  const [value, setValue] = useOptimistic(saved);
  const [isPending, startTransition] = useTransition();

  const save = (next: Value, action: WardrobeAction, formData: FormData) =>
    startTransition(async () => {
      setValue(() => next);
      const result = await action(wardrobeActionState, formData);
      if (result.status === "error") {
        showAppToast({ message: result.message || "That was not saved. Try again.", tone: "error" });
      }
    });

  return { value, isPending, save };
}

export function toFormData(fields: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [name, value] of Object.entries(fields)) formData.set(name, value);
  return formData;
}

"use client";

import { useState } from "react";
import { Field, FieldError, PillButton, SegmentedChips, TextArea } from "@/components/garderobe";
import {
  markNotificationPermissionPrompted,
  shouldPromptForNotificationPermission
} from "@/components/garderobe/wardrobe/notification-permission";
import { NotificationPermissionDialog } from "@/components/garderobe/wardrobe/notification-permission-dialog";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { submitTo, toastResult, useWardrobeAction } from "@/components/wardrobe/use-wardrobe-action";

/** Adds wears to a piece, either as a number or as one day with its details. */
export function LogWearForm({ garmentId, action }: { garmentId: string; action: WardrobeAction }) {
  const [mode, setMode] = useState<"quick" | "detail">("quick");
  const [savedCount, setSavedCount] = useState(0);
  const [isAskingToNotify, setIsAskingToNotify] = useState(false);
  const { dispatch, isPending, error } = useWardrobeAction(action, (result) => {
    if (result.status !== "success") return;
    toastResult(result, "The wear is saved.");
    setSavedCount((current) => current + 1);
    if (shouldPromptForNotificationPermission()) setIsAskingToNotify(true);
  });

  const answerNotifications = () => {
    markNotificationPermissionPrompted();
    setIsAskingToNotify(false);
  };

  return (
    <>
      {/* A new key after each save gives the next wear an empty form. */}
      <form key={savedCount} onSubmit={submitTo(dispatch)} className="flex flex-col gap-s20">
        <input type="hidden" name="garment_id" value={garmentId} />
        <input type="hidden" name="entry_mode" value={mode} />
        <SegmentedChips
          legend="what to log"
          hideLegend
          value={mode}
          onChange={setMode}
          options={[
            { value: "quick", label: "a number of wears" },
            { value: "detail", label: "one day" }
          ]}
        />
        {mode === "quick" ? (
          <Field label="wears to add" name="wears_to_add" type="number" inputMode="numeric" min="1" step="1" defaultValue="1" required />
        ) : (
          <>
            <input type="hidden" name="wears_to_add" value="1" />
            <Field label="worn on" name="worn_at" type="datetime-local" hint="Leave this empty for today." optional />
            <Field label="occasion" name="occasion" placeholder="Office" optional />
            <TextArea label="notes" name="notes" rows={2} optional />
          </>
        )}
        {error ? <FieldError>{error}</FieldError> : null}
        <PillButton type="submit" size="compact" variant="neutral" pending={isPending} pendingLabel="saving">
          log it
        </PillButton>
      </form>
      <NotificationPermissionDialog
        open={isAskingToNotify}
        onNotNow={answerNotifications}
        onTurnOn={() => {
          void window.Notification?.requestPermission();
          answerNotifications();
        }}
      />
    </>
  );
}

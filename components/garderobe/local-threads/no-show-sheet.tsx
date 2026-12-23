"use client";

import { BottomSheet, SheetAction } from "@/components/garderobe/bottom-sheet";
import { formatMeetingTime } from "@/components/garderobe/format";
import { MEETING_TIME_ZONE } from "./adelaide-time";

type NoShowSheetProps = {
  open: boolean;
  counterpartName: string;
  placeName: string;
  at: string;
  onReport: () => void;
  onClose: () => void;
};

/** A no-show counts on someone's record, so it is never one press away. */
export function NoShowSheet({ open, counterpartName, placeName, at, onReport, onClose }: NoShowSheetProps) {
  const when = formatMeetingTime(at, MEETING_TIME_ZONE);
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="they did not come?"
      description={`${counterpartName} was due at ${placeName}${when ? ` at ${when.time} on ${when.day}` : ""}. Reporting this shows on their profile as a missed handover.`}
    >
      <SheetAction onClick={onClose}>give it a bit longer</SheetAction>
      <SheetAction destructive last onClick={onReport}>
        they did not come
      </SheetAction>
    </BottomSheet>
  );
}

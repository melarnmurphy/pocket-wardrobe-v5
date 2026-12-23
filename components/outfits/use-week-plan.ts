"use client";

import { useCallback, useMemo, useState } from "react";
import type { OutfitWithItems } from "@/lib/domain/outfits";
import {
  createInitialWeek,
  fromDateIso,
  initialActiveDayKey,
  type PlannerGarment,
  type WeeklyPlanDay
} from "@/lib/domain/outfits/week-plan";

export type UpdateDays = (
  updater: (day: WeeklyPlanDay) => WeeklyPlanDay
) => void;

/** The seven days being planned and the one that is open. */
export function useWeekPlan(initial: {
  todayIso: string;
  preferredLocation: string | null;
  wardrobeItems: PlannerGarment[];
  savedOutfits: OutfitWithItems[];
}) {
  const [days, setDays] = useState(() =>
    createInitialWeek({ ...initial, today: fromDateIso(initial.todayIso) })
  );
  const [activeDayKey, setActiveDayKey] = useState(() =>
    initialActiveDayKey(days, fromDateIso(initial.todayIso))
  );

  const activeDay = useMemo(
    () => days.find((day) => day.key === activeDayKey) ?? days[0],
    [activeDayKey, days]
  );

  const updateDays = useCallback<UpdateDays>((updater) => {
    setDays((current) => current.map(updater));
  }, []);

  const updateDay = useCallback(
    (dayKey: string, updates: Partial<WeeklyPlanDay>) =>
      updateDays((day) => (day.key === dayKey ? { ...day, ...updates } : day)),
    [updateDays]
  );

  return { days, activeDay, openDay: setActiveDayKey, updateDays, updateDay };
}

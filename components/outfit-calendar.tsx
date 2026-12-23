"use client";

import { useMemo, useState, useTransition } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { OutfitWithItems } from "@/lib/domain/outfits";
import {
  buildMonthGrid,
  bucketOutfitsByDate,
  pickHeroImage,
  type DayCell
} from "@/lib/domain/outfits/calendar";
import type { WearDayEntry } from "@/lib/domain/wear-events/service";
import { planOutfitForDateAction, unplanOutfitAction } from "@/app/calendar/actions";
import { CutoutTile, HairlineListRow, PageHeader, PillButton, PillLink } from "@/components/garderobe";
import { showAppToast } from "@/lib/ui/app-toast";

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december"
];
const THUMBNAILS_PER_DAY = 3;

/** Names a day such as "saturday 22 august". It reads the key as UTC, so the day never shifts. */
function describeDate(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const weekday = (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
  const names = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
  return `${names[weekday]} ${day} ${MONTHS[month - 1]}`;
}

function plural(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** w3h: what was worn and what is planned, a month at a time, with the chosen day beside it. */
export function OutfitCalendar({
  outfits,
  todayKey,
  wearsByDate = new Map()
}: {
  outfits: OutfitWithItems[];
  todayKey: string;
  wearsByDate?: Map<string, WearDayEntry[]>;
}) {
  const [todayYear, todayMonth] = todayKey.split("-").map(Number); // month is 1-based
  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonth, setViewMonth] = useState(todayMonth);
  const [selected, setSelected] = useState(todayKey);

  const byDate = useMemo(() => bucketOutfitsByDate(outfits), [outfits]);
  const days = useMemo(() => buildMonthGrid(viewYear, viewMonth).weeks.flat(), [viewYear, viewMonth]);

  function shiftMonth(delta: number) {
    const shifted = viewYear * 12 + (viewMonth - 1) + delta;
    setViewYear(Math.floor(shifted / 12));
    setViewMonth((shifted % 12) + 1);
  }

  function goToToday() {
    setViewYear(todayYear);
    setViewMonth(todayMonth);
    setSelected(todayKey);
  }

  const wearsThisMonth = days.flatMap((cell) => (cell ? [wearsByDate.get(cell.date) ?? []] : []));
  const daysRecorded = wearsThisMonth.filter((wears) => wears.length > 0).length;
  const piecesWorn = new Set(wearsThisMonth.flat().map((wear) => wear.garmentId)).size;

  return (
    <>
      <PageHeader
        title={`${MONTHS[viewMonth - 1]} ${viewYear}`}
        summary={
          daysRecorded > 0
            ? `${plural(daysRecorded, "day")} recorded · ${plural(piecesWorn, "piece")} worn`
            : "Nothing recorded this month."
        }
        actions={
          <>
            <MonthButton label="previous month" onClick={() => shiftMonth(-1)}>
              <ChevronLeft size={16} strokeWidth={1.5} aria-hidden="true" />
            </MonthButton>
            <PillButton type="button" size="compact" variant="secondary" fullWidth={false} onClick={goToToday}>
              today
            </PillButton>
            <MonthButton label="next month" onClick={() => shiftMonth(1)}>
              <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
            </MonthButton>
          </>
        }
      />

      <div className="grid gap-s32 pt-s32 lg:grid-cols-12 lg:gap-s46">
        <div className="min-w-0 lg:col-span-8">
          <div aria-hidden="true" className="grid grid-cols-7 gap-s4 pb-s8 md:gap-s8">
            {WEEKDAYS.map((weekday) => (
              <span key={weekday} className="text-meta text-ink-meta">
                {weekday}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-s4 md:gap-s8">
            {days.map((cell, index) =>
              cell ? (
                <DayButton
                  key={cell.date}
                  cell={cell}
                  planned={byDate.get(cell.date)}
                  wears={wearsByDate.get(cell.date) ?? []}
                  isToday={cell.date === todayKey}
                  isSelected={cell.date === selected}
                  onSelect={() => setSelected(cell.date)}
                />
              ) : (
                <span key={`blank-${index}`} />
              )
            )}
          </div>
        </div>

        <aside className="min-w-0 lg:col-span-4">
          <div className="lg:sticky lg:top-s32">
            <DayDetail
              date={selected}
              planned={byDate.get(selected)}
              wears={wearsByDate.get(selected) ?? []}
              outfits={outfits}
            />
          </div>
        </aside>
      </div>
    </>
  );
}

function MonthButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="press flex size-11 items-center justify-center rounded-pill border border-line-control text-ink hover:border-ink"
    >
      {children}
    </button>
  );
}

function DayButton({
  cell,
  planned,
  wears,
  isToday,
  isSelected,
  onSelect
}: {
  cell: DayCell;
  planned: OutfitWithItems | undefined;
  wears: WearDayEntry[];
  isToday: boolean;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const plannedImage = planned ? pickHeroImage(planned) : null;
  // What was worn is a record, so it takes the place of what was planned.
  const thumbnails: { key: string; src: string | null }[] = wears.length
    ? wears.slice(0, THUMBNAILS_PER_DAY).map((wear, index) => ({ key: `${wear.garmentId}-${index}`, src: wear.previewUrl }))
    : planned
      ? [{ key: planned.id, src: plannedImage }]
      : [];

  const label = [
    describeDate(cell.date),
    isToday ? "today" : null,
    wears.length ? `${plural(wears.length, "piece")} worn` : null,
    planned ? "outfit planned" : null
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isSelected}
      onClick={onSelect}
      className={[
        "press flex aspect-[.7] min-w-0 flex-col justify-between rounded-control border p-s4 text-left text-meta md:aspect-square md:p-s8",
        isSelected ? "border-oxblood text-oxblood shadow-[inset_0_0_0_1px_var(--color-oxblood)]" : "text-slate hover:border-ink",
        !isSelected && planned && !wears.length ? "border-dashed border-line-control" : "",
        !isSelected && !(planned && !wears.length) ? "border-line-section" : "",
        isToday ? "bg-paper font-semibold" : ""
      ].join(" ")}
    >
      <span className="flex w-full items-baseline justify-between gap-s4">
        {cell.day}
        {isToday ? <span className="hidden font-normal text-oxblood md:inline">today</span> : null}
        {!isToday && planned && !wears.length ? <span className="hidden text-ink-meta md:inline">planned</span> : null}
      </span>
      <span className="flex w-full gap-s4">
        {thumbnails.map((thumbnail, index) => (
          <CutoutTile
            key={thumbnail.key}
            src={thumbnail.src}
            alt=""
            sizes="40px"
            className={index === 0 ? "w-full max-w-[26px] md:max-w-[30px]" : "hidden w-full max-w-[30px] md:block"}
          />
        ))}
      </span>
    </button>
  );
}

function DayDetail({
  date,
  planned,
  wears,
  outfits
}: {
  date: string;
  planned: OutfitWithItems | undefined;
  wears: WearDayEntry[];
  outfits: OutfitWithItems[];
}) {
  const [isPending, startTransition] = useTransition();
  const unplanned = outfits.filter((outfit) => !outfit.planned_for);

  function plan(outfitId: string) {
    if (isPending) return;
    startTransition(async () => {
      const result = await planOutfitForDateAction(outfitId, date);
      showAppToast(
        result.status === "success"
          ? { message: "Outfit planned.", tone: "success" }
          : { message: result.message, tone: "error" }
      );
    });
  }

  function unplan(outfitId: string) {
    startTransition(async () => {
      const result = await unplanOutfitAction(outfitId);
      showAppToast(
        result.status === "success"
          ? { message: "Plan removed.", tone: "success" }
          : { message: result.message, tone: "error" }
      );
    });
  }

  return (
    <section aria-live="polite" className="border-t border-line-section pt-s20 lg:border-0 lg:pt-0">
      <h2 className="text-section text-ink">{describeDate(date)}</h2>

      {wears.length > 0 ? (
        <div className="pt-s20">
          <h3 className="pb-s8 text-body text-slate">what you wore</h3>
          <PieceStrip
            pieces={wears.map((wear, index) => ({
              key: `${wear.garmentId}-${index}`,
              src: wear.previewUrl,
              name: wear.title ?? wear.category
            }))}
          />
        </div>
      ) : null}

      {planned ? (
        <div className="pt-s20">
          <h3 className="pb-s8 text-body text-slate">planned: {planned.title ?? "an outfit"}</h3>
          <PieceStrip
            pieces={planned.items.map((item) => ({
              key: item.id,
              src: item.garment.preview_url ?? null,
              name: item.garment.title ?? item.garment.category
            }))}
          />
          <div className="pt-s20">
            <PillButton
              type="button"
              size="compact"
              variant="secondary"
              fullWidth={false}
              pending={isPending}
              pendingLabel="removing"
              onClick={() => unplan(planned.id)}
            >
              remove from this day
            </PillButton>
          </div>
        </div>
      ) : unplanned.length > 0 ? (
        <div className="pt-s20">
          <h3 className="text-body text-slate">plan one of your saved outfits</h3>
          <ul>
            {unplanned.map((outfit, index) => (
              <li key={outfit.id}>
                <button
                  type="button"
                  aria-disabled={isPending || undefined}
                  onClick={() => plan(outfit.id)}
                  className="group/row w-full text-left aria-disabled:opacity-45"
                >
                  <HairlineListRow
                    last={index === unplanned.length - 1}
                    title={outfit.title ?? "saved outfit"}
                    meta={outfit.items.map((item) => item.garment.category).join(", ")}
                    trailing={<span className="text-body text-oxblood">plan it</span>}
                  />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="pt-s20">
          <p className="pb-s20 text-body text-slate">
            Nothing is planned. Save an outfit first, and it will be ready to plan here.
          </p>
          <PillLink href="/outfits" size="compact" variant="secondary" fullWidth={false}>
            build an outfit
          </PillLink>
        </div>
      )}
    </section>
  );
}

function PieceStrip({ pieces }: { pieces: { key: string; src: string | null; name: string }[] }) {
  return (
    <ul className="grid grid-cols-4 gap-s8 md:grid-cols-6 lg:grid-cols-3">
      {pieces.map((piece) => (
        <li key={piece.key} className="min-w-0">
          <CutoutTile src={piece.src} alt="" sizes="(min-width: 768px) 120px, 22vw" />
          <span className="block truncate pt-s4 text-meta text-ink-meta">{piece.name}</span>
        </li>
      ))}
    </ul>
  );
}

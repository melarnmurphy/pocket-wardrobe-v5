"use client";

import { useState } from "react";
import { saveTodayOutfitAction, suggestTodayOutfitWithWeatherAction } from "@/app/wardrobe/today-actions";
import { FieldError, PillButton, PillLink } from "@/components/garderobe";
import { PageSection } from "@/components/garderobe/templates";
import { LookNotes } from "@/components/outfits/look-notes";
import { LookPieces } from "@/components/outfits/look-pieces";
import { fetchWeather, locatePerson } from "@/components/outfits/weather-client";
import { chipsFromOutfit, ReasonStrip } from "@/components/reason-strip";
import type { GeneratedOutfit } from "@/lib/domain/outfits";
import { buildOutfitExplanation } from "@/lib/domain/outfits/explanation";
import { describeMissing, hasBase, missingRoles } from "@/lib/domain/outfits/composition";
import { toDateIso } from "@/lib/domain/outfits/week-plan";
import { showAppToast } from "@/lib/ui/app-toast";

type TodayOutfitCardProps = {
  outfit: GeneratedOutfit;
  extraChips?: string[];
  /** For a page that already has a main action. */
  compact?: boolean;
};

/** The suggested look for today, which can be matched to the weather outside. */
export function TodayOutfitCard({ outfit, extraChips, compact = false }: TodayOutfitCardProps) {
  const [matched, setMatched] = useState<{ outfit: GeneratedOutfit; weather: string } | null>(null);
  const [pending, setPending] = useState<"weather" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const shown = matched?.outfit ?? outfit;

  async function matchToWeather() {
    setPending("weather");
    setError(null);
    try {
      const forecast = await fetchWeather(await locatePerson());
      const result = await suggestTodayOutfitWithWeatherAction(forecast.profile);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setIsSaved(false);
      setMatched({
        outfit: result.outfit,
        weather: `${forecast.profile_label} in ${forecast.location_label}`
      });
    } catch (weatherError) {
      setError(
        weatherError instanceof Error ? weatherError.message : "We couldn't load the forecast. Try again."
      );
    } finally {
      setPending(null);
    }
  }

  async function save() {
    setPending("save");
    setError(null);
    try {
      await saveTodayOutfitAction(toFormData(shown, new Date()));
      setIsSaved(true);
      showAppToast({ tone: "success", message: "Your look is saved to the calendar." });
    } catch {
      setError("We couldn't save this look. Try again.");
    } finally {
      setPending(null);
    }
  }

  if (!hasBase(shown.garments)) {
    return (
      <PageSection title="what to wear today">
        <p className="text-statement text-ink">
          Today&rsquo;s look still needs {describeMissing(missingRoles(shown.garments))}. Nothing in your wardrobe
          is free and right for an ordinary day.
        </p>
        <div className="pt-s20">
          <PillLink
            href="/wardrobe?create=1"
            variant={compact ? "secondary" : "primary"}
            fullWidth={false}
          >
            add a piece
          </PillLink>
        </div>
      </PageSection>
    );
  }

  return (
    <PageSection title="what to wear today">
      <div className="grid gap-s32 md:grid-cols-12 md:gap-x-s46">
        <div className="min-w-0 md:col-span-7">
          <LookPieces garments={shown.garments} />
          <LookNotes outfit={shown} />
        </div>
        <div className="flex flex-col gap-s20 md:col-span-5">
          <ReasonStrip chips={chipsFromOutfit(shown, extraChips)} />
          {matched ? <p className="text-body text-slate">Chosen for {matched.weather}.</p> : null}
          <div className="flex flex-wrap items-center gap-s8">
            <PillButton
              type="button"
              variant={compact ? "secondary" : "primary"}
              fullWidth={false}
              onClick={save}
              pending={pending === "save"}
              pendingLabel="saving"
              disabled={isSaved || pending === "weather"}
            >
              {isSaved ? "saved" : "wear this"}
            </PillButton>
            <PillButton
              type="button"
              variant="secondary"
              fullWidth={false}
              onClick={matchToWeather}
              pending={pending === "weather"}
              pendingLabel="checking"
              disabled={pending === "save"}
            >
              match the weather
            </PillButton>
          </div>
          {error ? <FieldError>{error}</FieldError> : null}
        </div>
      </div>
    </PageSection>
  );
}

/** The date comes from the person's device, because the look is for their day. */
function toFormData(outfit: GeneratedOutfit, now: Date): FormData {
  const formData = new FormData();
  formData.set("local_date", toDateIso(now));
  formData.set("local_hour", String(now.getHours()));
  formData.set(
    "garments",
    JSON.stringify(outfit.garments.map((garment) => ({ garment_id: garment.id, role: garment.role })))
  );
  formData.set(
    "title",
    outfit.garments
      .map((garment) => garment.title?.trim() || garment.category)
      .join(", ")
      .slice(0, 200)
  );
  if (outfit.explanation) formData.set("explanation", outfit.explanation);
  formData.set("explanation_json", JSON.stringify(buildOutfitExplanation(outfit)));
  return formData;
}

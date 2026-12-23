"use client";

import { useState } from "react";
import { Chip, Field, FieldError, PillButton, SegmentedChips, Select } from "@/components/garderobe";
import type { WeatherLookup } from "@/components/outfits/use-planner-weather";
import { WeatherMark } from "@/components/outfits/weather-mark";
import {
  choosePrimaryEvent,
  DRESS_CODE_OPTIONS,
  formatOccasionText,
  parseOccasion,
  PRIMARY_EVENT_OPTIONS,
  toggleSecondaryEvent
} from "@/lib/domain/outfits/planner-occasion";
import { summariseWeather, WEATHER_PROFILE_LABELS } from "@/lib/domain/outfits/planner-weather";
import type { WeeklyPlanDay } from "@/lib/domain/outfits/week-plan";
import { weatherProfiles, type WeatherProfile } from "@/lib/domain/style-rules/knowledge/weather";

type UpdateContext = (updates: Partial<WeeklyPlanDay>) => void;

/** What the day holds: the occasion, how dressed up it is and the weather. */
export function PlanningContextFields({
  day,
  weather,
  onUpdate
}: {
  day: WeeklyPlanDay;
  weather: { pending: WeatherLookup | null; error: string | null; lookUp: (kind: WeatherLookup) => void };
  onUpdate: UpdateContext;
}) {
  return (
    <div className="flex flex-col gap-s32">
      <OccasionFields occasion={day.occasion} onChange={(occasion) => onUpdate({ occasion })} />
      <Select
        label="dress code"
        value={day.dressCode}
        onChange={(event) => onUpdate({ dressCode: event.target.value })}
        options={[...DRESS_CODE_OPTIONS]}
      />
      <WeatherFields day={day} weather={weather} onUpdate={onUpdate} />
    </div>
  );
}

function OccasionFields({
  occasion,
  onChange
}: {
  occasion: string;
  onChange: (occasion: string) => void;
}) {
  const parsed = parseOccasion(occasion);
  const extras = PRIMARY_EVENT_OPTIONS.filter(
    (option) => option.key !== "custom" && option.label !== parsed.primaryLabel
  );

  return (
    <div className="flex flex-col gap-s20">
      <div role="group" aria-label="occasion" className="flex flex-col gap-s8">
        <p aria-hidden="true" className="text-body text-ink">
          occasion
        </p>
        <div className="flex flex-wrap gap-s8">
          {PRIMARY_EVENT_OPTIONS.map((option) => (
            <Chip
              key={option.key}
              type="button"
              pressed={
                option.key === "custom" ? parsed.isCustomPrimary : parsed.primaryLabel === option.label
              }
              onClick={() => onChange(choosePrimaryEvent(occasion, option.key))}
            >
              {option.key === "custom" ? "something else" : option.label.toLowerCase()}
            </Chip>
          ))}
        </div>
      </div>

      {parsed.isCustomPrimary ? (
        <CustomOccasionField
          initialText={parsed.primaryText === "Custom" ? "" : parsed.primaryText}
          onChange={(text) => onChange(formatOccasionText(text.trim() || "Custom", parsed.secondaryLabels))}
        />
      ) : null}

      {parsed.primaryText ? (
        <div role="group" aria-label="also that day" className="flex flex-col gap-s8">
          <p aria-hidden="true" className="flex justify-between text-body text-ink">
            also that day <span className="text-meta text-ink-meta">optional</span>
          </p>
          <div className="flex flex-wrap gap-s8">
            {extras.map((option) => (
              <Chip
                key={option.key}
                type="button"
                pressed={parsed.secondaryLabels.includes(option.label)}
                onClick={() => onChange(toggleSecondaryEvent(occasion, option.label))}
              >
                {option.label.toLowerCase()}
              </Chip>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Holds the text as typed. The saved occasion is trimmed, which would swallow each space. */
function CustomOccasionField({
  initialText,
  onChange
}: {
  initialText: string;
  onChange: (text: string) => void;
}) {
  const [text, setText] = useState(initialText);

  return (
    <Field
      label="what is the occasion?"
      value={text}
      maxLength={80}
      onChange={(event) => {
        setText(event.target.value);
        onChange(event.target.value);
      }}
      placeholder="A graduation lunch"
    />
  );
}

function WeatherFields({
  day,
  weather,
  onUpdate
}: {
  day: WeeklyPlanDay;
  weather: { pending: WeatherLookup | null; error: string | null; lookUp: (kind: WeatherLookup) => void };
  onUpdate: UpdateContext;
}) {
  const summary = summariseWeather(day);

  return (
    <div className="flex flex-col gap-s20">
      <SegmentedChips
        legend="weather"
        value={day.weatherMode}
        onChange={(weatherMode) => onUpdate({ weatherMode })}
        options={[
          { value: "auto", label: "follow the forecast" },
          { value: "manual", label: "choose it myself" }
        ]}
      />

      <p className="flex items-center gap-s8 text-body text-slate">
        <WeatherMark profile={summary.profile} />
        {[summary.label, summary.temperatureLabel, summary.sourceLabel].filter(Boolean).join(", ")}
      </p>

      {day.weatherMode === "manual" ? (
        <Select
          label="kind of weather"
          value={day.manualWeatherProfile}
          onChange={(event) =>
            onUpdate({ manualWeatherProfile: event.target.value as WeatherProfile })
          }
          options={weatherProfiles.map((profile) => ({
            value: profile,
            label: WEATHER_PROFILE_LABELS[profile]
          }))}
        />
      ) : (
        <div className="flex flex-col gap-s14">
          <Field
            label="where you will be"
            value={day.locationQuery}
            onChange={(event) => onUpdate({ locationQuery: event.target.value })}
            placeholder="Adelaide"
          />
          <div className="flex flex-wrap gap-s8">
            <PillButton
              type="button"
              variant="secondary"
              size="compact"
              fullWidth={false}
              onClick={() => weather.lookUp("place")}
              pending={weather.pending === "place"}
              pendingLabel="checking"
            >
              check the forecast
            </PillButton>
            <PillButton
              type="button"
              variant="secondary"
              size="compact"
              fullWidth={false}
              onClick={() => weather.lookUp("current")}
              pending={weather.pending === "current"}
              pendingLabel="finding you"
            >
              use my location
            </PillButton>
          </div>
          {weather.error ? <FieldError>{weather.error}</FieldError> : null}
        </div>
      )}
    </div>
  );
}

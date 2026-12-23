"use client";

import { Chip, Field } from "@/components/garderobe";
import { useStoredValueHint } from "@/components/style-rule-preview";
import type { BlankDef } from "@/lib/domain/style-rules/templates";

type TextBlank = Extract<BlankDef, { kind: "text" }>;

const SUGGESTIONS_SHOWN = 8;

/** One blank in a rule. The suggestions narrow as the person types. */
export function StyleRuleBlankInput({
  blank,
  valueType,
  value,
  onChange
}: {
  blank: TextBlank;
  valueType: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const hint = useStoredValueHint(valueType, value);
  const typed = value.trim().toLowerCase();
  const isSuggestion = blank.suggestions.includes(value);
  const suggestions = blank.suggestions
    .filter((suggestion) => isSuggestion || suggestion.toLowerCase().includes(typed))
    .slice(0, SUGGESTIONS_SHOWN);
  // A chosen suggestion stays in view, even when it is not one of the first few.
  if (isSuggestion && !suggestions.includes(value)) suggestions[SUGGESTIONS_SHOWN - 1] = value;

  return (
    <div>
      <Field
        label={blank.label}
        value={value}
        hint={hint}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
      />
      {suggestions.length > 0 ? (
        <div className="flex flex-wrap gap-s4 pt-s8" role="group" aria-label={`suggestions for ${blank.label}`}>
          {suggestions.map((suggestion) => (
            <Chip
              key={suggestion}
              type="button"
              pressed={value === suggestion}
              onClick={() => onChange(suggestion)}
            >
              {suggestion}
            </Chip>
          ))}
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { useState } from "react";
import { Field, TextArea } from "@/components/garderobe";
import type { PendingDraft } from "@/lib/domain/ingestion/service";
import {
  confidenceCue,
  DRAFT_FIELD_LABELS,
  LOW_CONFIDENCE,
  type DraftEdit,
  type DraftField
} from "@/lib/domain/wardrobe/draft-review";

const FIELDS: DraftField[] = [
  "title",
  "category",
  "colour",
  "brand",
  "material",
  "style",
  "retailer",
  "purchase_price",
  "purchase_currency"
];

export function draftFieldId(draftId: string, field: DraftField): string {
  return `draft-${draftId}-${field}`;
}

/** Everything that was read about a piece, with a note on each reading that is a guess. */
export function DraftFields({
  draft,
  edit,
  onChange
}: {
  draft: PendingDraft;
  edit: DraftEdit;
  onChange: (field: DraftField, value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-s20">
      <div className="grid gap-s20 sm:grid-cols-2">
        {FIELDS.map((field) => (
          <DraftFieldControl
            key={field}
            draft={draft}
            field={field}
            value={edit[field]}
            onChange={(value) => onChange(field, value)}
          />
        ))}
      </div>
      <TextArea
        label="notes"
        rows={2}
        value={edit.notes}
        onChange={(event) => onChange("notes", event.target.value)}
        optional
      />
    </div>
  );
}

export function DraftFieldControl({
  draft,
  field,
  value,
  onChange
}: {
  draft: PendingDraft;
  field: DraftField;
  value: string;
  onChange: (value: string) => void;
}) {
  const [isAnswered, setIsAnswered] = useState(false);
  const confidence = draft.payload.field_confidence?.[field];
  const cue = confidenceCue(confidence, draft.payload.field_provenance?.[field]);

  // A doubtful fabric is asked as a question, so that a guess never reads as a fact.
  const isQuestion =
    field === "material" && !isAnswered && Boolean(value.trim()) && confidence !== undefined && confidence < LOW_CONFIDENCE;

  if (isQuestion) {
    return (
      <div className="flex flex-col gap-s8">
        <span className="text-body text-ink">{DRAFT_FIELD_LABELS[field]}</span>
        <button
          type="button"
          onClick={() => setIsAnswered(true)}
          className="h-11 rounded-control border border-dashed border-oxblood bg-cream px-3 text-left text-item text-oxblood"
        >
          {value.trim().toLowerCase()}?
        </button>
        <p className="text-meta text-ink-meta">{cue?.note}</p>
      </div>
    );
  }

  return (
    <Field
      id={draftFieldId(draft.id, field)}
      label={DRAFT_FIELD_LABELS[field]}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      hint={cue ? (cue.level === "doubtful" ? `Please check this. It was ${cue.note}.` : cue.note) : undefined}
      required={field === "title" || field === "category"}
      {...(field === "purchase_price"
        ? { type: "number", min: "0", step: "0.01", inputMode: "decimal" as const }
        : {})}
      {...(field === "purchase_currency" ? { maxLength: 3, placeholder: "AUD" } : {})}
    />
  );
}

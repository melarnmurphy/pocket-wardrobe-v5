"use client";

import { useState } from "react";
import { Chip, CutoutTile, Field, FieldError, PillButton } from "@/components/garderobe";
import type { PendingDraft } from "@/lib/domain/ingestion/service";
import { canonicalWardrobeColours } from "@/lib/domain/wardrobe/colours";
import {
  confidenceCue,
  DRAFT_FIELD_LABELS,
  fieldsToCheck,
  PHOTO_FIELDS,
  type DraftEdit,
  type DraftField
} from "@/lib/domain/wardrobe/draft-review";
import { isCentredCategory } from "@/lib/domain/wardrobe/piece";

const QUESTIONS: Partial<Record<DraftField, string>> = {
  title: "what do you call it?",
  colour: "what colour is it?",
  brand: "who made it?",
  material: "what is it made of?",
  retailer: "where is it from?",
  purchase_price: "what did you pay?"
};

/** Asks about one uncertain reading at a time, with the photo beside the question. */
export function PieceQuestion({
  draft,
  edit,
  onChange,
  position,
  isLast,
  isAdding,
  error,
  onNext
}: {
  draft: PendingDraft;
  edit: DraftEdit;
  onChange: (field: DraftField, value: string) => void;
  position: { current: number; total: number };
  isLast: boolean;
  isAdding: boolean;
  error: string | null;
  /** Called after the last question about this piece. */
  onNext: () => void;
}) {
  const open = fieldsToCheck(draft);
  const [field, setField] = useState<DraftField>(open[0]);
  const nextField = open[open.indexOf(field) + 1];
  const cue = confidenceCue(draft.payload.field_confidence?.[field], draft.payload.field_provenance?.[field]);
  const advance = () => (nextField ? setField(nextField) : onNext());

  return (
    <div className="grid gap-s20 md:grid-cols-12 md:gap-x-s46">
      <div className="mx-auto w-1/2 md:col-span-6 md:w-full">
        <CutoutTile
          src={draft.preview_url}
          alt={draft.payload.title || "the piece in your photo"}
          centre={isCentredCategory(draft.payload.category)}
          sizes="(min-width: 768px) 45vw, 50vw"
        />
      </div>
      <form
        className="flex min-w-0 flex-col gap-s20 md:col-span-6"
        onSubmit={(event) => {
          event.preventDefault();
          advance();
        }}
      >
        <div>
          <p className="text-meta text-ink-meta">
            piece {position.current} of {position.total}
          </p>
          <h1 className="pt-s8 text-title text-ink">{QUESTIONS[field] ?? `what ${DRAFT_FIELD_LABELS[field]} is it?`}</h1>
        </div>

        {field === "colour" ? (
          <div role="group" aria-label="colour" className="flex flex-wrap gap-s8">
            {canonicalWardrobeColours.map((colour) => (
              <Chip
                key={colour.family}
                type="button"
                className="gap-s8"
                pressed={edit.colour.toLowerCase() === colour.family}
                onClick={() => onChange("colour", colour.family)}
              >
                <span
                  aria-hidden="true"
                  className="size-3 rounded-full border border-line-control"
                  style={{ backgroundColor: colour.hex }}
                />
                {colour.family}
              </Chip>
            ))}
          </div>
        ) : (
          <Field
            key={field}
            label={DRAFT_FIELD_LABELS[field]}
            value={edit[field]}
            onChange={(event) => onChange(field, event.target.value)}
            {...(field === "purchase_price"
              ? { type: "number", min: "0", step: "0.01", inputMode: "decimal" as const }
              : {})}
          />
        )}
        {cue ? <p className="text-meta text-ink-meta">{cue.note}</p> : null}

        {error ? <FieldError>{error}</FieldError> : null}
        <PillButton type="submit" size="compact" pending={isAdding} pendingLabel="adding">
          {nextField || !isLast ? "next" : "add to my wardrobe"}
        </PillButton>

        <dl className="border-t border-line-section">
          {PHOTO_FIELDS.map((name) => (
            <div key={name} className="flex items-center justify-between gap-s20 border-b border-line last:border-0">
              <dt className={`text-body ${name === field ? "text-ink" : "text-ink-meta"}`}>{DRAFT_FIELD_LABELS[name]}</dt>
              <dd className="min-w-0">
                <button
                  type="button"
                  aria-current={name === field || undefined}
                  aria-label={`change the ${DRAFT_FIELD_LABELS[name]}`}
                  onClick={() => setField(name)}
                  className="min-h-11 max-w-full truncate text-right text-body text-ink underline decoration-line-control underline-offset-4 hover:text-oxblood"
                >
                  {edit[name] || "add"}
                </button>
              </dd>
            </div>
          ))}
        </dl>
      </form>
    </div>
  );
}

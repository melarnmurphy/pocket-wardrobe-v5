"use client";

import Link from "next/link";
import type { Route } from "next";
import { FieldError, PillButton, Tag, TextLink } from "@/components/garderobe";
import { DraftFields, draftFieldId } from "@/components/wardrobe/review/draft-fields";
import { DraftPhoto } from "@/components/wardrobe/review/draft-photo";
import type { PendingDraft } from "@/lib/domain/ingestion/service";
import { LOW_CONFIDENCE, type DraftEdit, type DraftField } from "@/lib/domain/wardrobe/draft-review";
import { readableLabel } from "@/lib/domain/wardrobe/piece";

const SOURCE_NAMES: Record<string, string> = {
  product_url: "product link",
  website_image: "web picture",
  read_email: "email",
  pdf: "PDF"
};

/** One piece read from a link or a receipt, to correct and then add or leave out. */
export function DraftRow({
  draft,
  edit,
  onChange,
  running,
  error,
  onAccept,
  onReject,
  onMatchPrice
}: {
  draft: PendingDraft;
  edit: DraftEdit;
  onChange: (field: DraftField, value: string) => void;
  running: "accept" | "reject" | null;
  error?: string;
  onAccept: () => void;
  onReject: () => void;
  onMatchPrice: () => void;
}) {
  const { payload } = draft;
  const advice = readAdvice(draft);
  const matches = payload.price_match_candidates?.length ?? 0;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onAccept();
      }}
      className="flex flex-col gap-s20 border-t border-line-section py-s32"
    >
      <div className="flex gap-s20">
        <DraftPhoto draft={draft} />
        <div className="min-w-0 flex-1">
          <h3 className="text-statement text-ink">{payload.source_label || edit.title || payload.tag}</h3>
          <p className="pt-s4 text-meta text-ink-meta">
            {[payload.role, `from a ${SOURCE_NAMES[payload.source_type] ?? readableLabel(payload.source_type)}`].filter(Boolean).join(" · ")}
          </p>
          <div className="pt-s8">
            {payload.confidence < LOW_CONFIDENCE ? (
              <Tag tone="question">{Math.round(payload.confidence * 100)}% sure</Tag>
            ) : (
              <Tag>{Math.round(payload.confidence * 100)}% sure</Tag>
            )}
          </div>
          {advice ? (
            <div className="pt-s14">
              <p className="text-body text-slate">{advice.text}</p>
              <TextLink
                type="button"
                className="h-11!"
                onClick={() => document.getElementById(draftFieldId(draft.id, advice.field))?.focus()}
              >
                {advice.label}
              </TextLink>
            </div>
          ) : null}
        </div>
      </div>

      {payload.duplicate_hint ? (
        <p className="border-y border-line-section py-s14 text-body text-ink">
          You might already own this. It is {Math.round(payload.duplicate_hint.similarity * 100)}% like your{" "}
          <Link
            href={`/wardrobe/${payload.duplicate_hint.garment_id}` as Route}
            target="_blank"
            className="text-oxblood underline underline-offset-4"
          >
            {(payload.duplicate_hint.title || payload.duplicate_hint.category).toLowerCase()}
          </Link>
          .
        </p>
      ) : null}

      {matches >= 2 ? (
        <PillButton type="button" size="compact" variant="secondary" fullWidth={false} onClick={onMatchPrice} className="self-start">
          this price fits {matches} pieces
        </PillButton>
      ) : null}

      <DraftFields draft={draft} edit={edit} onChange={onChange} />

      {error ? <FieldError>{error}</FieldError> : null}
      <div className="flex gap-s8">
        <PillButton
          type="submit"
          size="compact"
          variant="neutral"
          pending={running === "accept"}
          pendingLabel="adding"
          disabled={running === "reject"}
        >
          add this piece
        </PillButton>
        <PillButton
          type="button"
          size="compact"
          variant="secondary"
          pending={running === "reject"}
          disabled={running === "accept"}
          onClick={onReject}
        >
          leave it out
        </PillButton>
      </div>
    </form>
  );
}

/** What to look at first when a reading is weak, and why it is weak. */
function readAdvice({ payload }: PendingDraft): { text: string; field: DraftField; label: string } | null {
  if (payload.extraction_source === "URL fallback") {
    return {
      text: "The shop's page told us very little, so most of this comes from the link itself. Start with the name.",
      field: "title",
      label: "check the name"
    };
  }
  if (payload.extraction_source === "filename fallback") {
    return {
      text: "We could not read the receipt, so this comes from its file name. A clearer photo or the pasted text works better.",
      field: "retailer",
      label: "check the shop"
    };
  }
  return null;
}

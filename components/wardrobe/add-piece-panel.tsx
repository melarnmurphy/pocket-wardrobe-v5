"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { FieldError, PillButton, SegmentedChips, SidePanel, Field, TextArea } from "@/components/garderobe";
import { UploadFailedDialog } from "@/components/garderobe/wardrobe/upload-failed-dialog";
import { FileField, PhotoField } from "@/components/wardrobe/file-field";
import { IdentityFields, PurchaseFields, WearingFields } from "@/components/wardrobe/garment-fields";
import type { AddPiece } from "@/components/wardrobe/use-add-piece";
import { submitTo } from "@/components/wardrobe/use-wardrobe-action";
import type { CreateSource } from "@/lib/domain/wardrobe/browse-url";

const FORM_ID = "add-piece";

const SOURCES: Array<{ value: CreateSource; label: string }> = [
  { value: "photo", label: "photo" },
  { value: "product_url", label: "product link" },
  { value: "receipt", label: "receipt" },
  { value: "manual", label: "by hand" }
];

/** Adds one piece, from whichever record of it someone has to hand. */
export function AddPiecePanel({
  open,
  onClose,
  source,
  onSourceChange,
  adding,
  canReadPhotos
}: {
  open: boolean;
  onClose: () => void;
  source: CreateSource;
  onSourceChange: (source: CreateSource) => void;
  adding: AddPiece;
  /** Whether the plan fills in a piece's details from its photo. */
  canReadPhotos: boolean;
}) {
  const forms: Record<
    CreateSource,
    { attempt: AddPiece["manual"]; about: string; submit: string; pending: string; fields: ReactNode }
  > = {
    photo: {
      attempt: adding.photo,
      about: canReadPhotos
        ? "We read the category and colour from the photo, and you check them before the piece is added."
        : "Your photo goes to a draft, where you fill in the details before the piece is added.",
      submit: canReadPhotos ? "read this photo" : "use this photo",
      pending: canReadPhotos ? "reading" : "uploading",
      fields: (
        <>
          <PhotoField label="photo" hint="JPEG, PNG or WEBP. A large photo is made smaller for you." withSize />
          <p className="text-body text-slate">
            Adding more than one?{" "}
            <Link href="/wardrobe/batch/new" className="text-oxblood underline underline-offset-4 hover:text-oxblood-dark">
              Choose several photos
            </Link>{" "}
            at once.
          </p>
        </>
      )
    },
    product_url: {
      attempt: adding.productLink,
      about: "Paste the page of a piece you own. We bring in its name, price and picture when the shop shows them.",
      submit: "add from link",
      pending: "adding",
      fields: (
        <>
          <Field
            label="product link"
            name="product_url"
            type="url"
            inputMode="url"
            placeholder="https://example.com/products/ivory-trench"
            required
          />
          <Field label="name" name="title_hint" placeholder="Ivory oversized trench" optional />
          <TextArea label="notes" name="notes" rows={3} optional />
        </>
      )
    },
    receipt: {
      attempt: adding.receipt,
      about: "We list what is on the receipt, and you check each piece before it is added.",
      submit: "read this receipt",
      pending: "reading",
      fields: (
        <>
          <FileField
            label="receipt"
            name="receipt"
            accept=".pdf,image/*"
            photoUse="receipt"
            prompt="choose a PDF or a photo"
            hint="A photo of any size, or a PDF up to 4MB."
            required
            withSize
          />
          <TextArea
            label="receipt text"
            name="receipt_text"
            rows={4}
            hint="Pasted text gives the best result when a photo is hard to read."
            optional
          />
          <TextArea label="notes" name="notes" rows={2} hint="Say which line to look for, if there are many." optional />
        </>
      )
    },
    manual: {
      attempt: adding.manual,
      about: "Only the category is needed now. The rest can wait.",
      submit: "add this piece",
      pending: "adding",
      fields: (
        <>
          <PhotoField label="photo" hint="JPEG, PNG or WEBP. A large photo is made smaller for you." withSize />
          <IdentityFields />
          <details className="border-y border-line-section">
            <summary className="flex min-h-11 cursor-pointer items-center py-s14 text-item text-ink hover:text-oxblood">
              size, season and price
            </summary>
            <div className="flex flex-col gap-s20 pb-s20 pt-s8">
              <WearingFields />
              <PurchaseFields currency="AUD" />
            </div>
          </details>
        </>
      )
    }
  };

  const { attempt, about, submit, pending, fields } = forms[source];

  return (
    <>
      <SidePanel
        open={open}
        onClose={onClose}
        title="add a piece"
        footer={
          <PillButton type="submit" form={FORM_ID} pending={attempt.isPending} pendingLabel={pending}>
            {submit}
          </PillButton>
        }
      >
        <SegmentedChips
          legend="start from"
          hideLegend
          value={source}
          onChange={onSourceChange}
          options={SOURCES.map((option) => ({ ...option, disabled: attempt.isPending && option.value !== source }))}
        />
        <p className="pt-s14 text-body text-slate">{about}</p>
        <form
          key={source}
          id={FORM_ID}
          onSubmit={submitTo(attempt.dispatch)}
          className="flex flex-col gap-s20 pt-s20"
        >
          {fields}
          {attempt.error ? <FieldError>{attempt.error}</FieldError> : null}
        </form>
      </SidePanel>
      <UploadFailedDialog
        open={open && adding.isLinkDead}
        errorCode="dead_url"
        onClose={adding.dismissDeadLink}
        onRetry={() => {
          adding.dismissDeadLink();
          onSourceChange("manual");
        }}
      />
    </>
  );
}

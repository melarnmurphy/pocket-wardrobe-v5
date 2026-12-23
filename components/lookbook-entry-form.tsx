"use client";

import { useId } from "react";
import { Field, FieldError, PillButton, Select, SidePanel, TextArea } from "@/components/garderobe";
import { LookbookImageUpload } from "@/components/lookbook-image-upload";
import { SOURCE_OPTIONS } from "@/components/lookbook-labels";
import { submitTo } from "@/components/wardrobe/use-wardrobe-action";
import type { LookbookListItem } from "@/lib/domain/lookbook/service";
import { useToastedAction, type FormAction } from "@/lib/ui/use-toasted-action";

/** Saves a new reference, in a panel beside the board. */
export function LookbookEntryForm({
  open,
  onClose,
  action
}: {
  open: boolean;
  onClose: () => void;
  action: FormAction;
}) {
  const formId = useId();
  const [state, formAction, isPending] = useToastedAction(action, "Reference saved.", onClose);

  return (
    <SidePanel
      open={open}
      onClose={onClose}
      title="save a reference"
      description="A look you like or a piece you want. It stays separate from what you own."
      footer={
        <PillButton type="submit" form={formId} size="compact" pending={isPending} pendingLabel="saving">
          save it
        </PillButton>
      }
    >
      <form id={formId} onSubmit={submitTo(formAction)} className="flex flex-col gap-s20">
        <LookbookImageUpload name="image" accept="image/*" />
        <LookbookEntryFields />
        {state.status === "error" && state.message ? <FieldError>{state.message}</FieldError> : null}
      </form>
    </SidePanel>
  );
}

/** The fields shared by saving a reference and editing one. */
export function LookbookEntryFields({ entry }: { entry?: LookbookListItem }) {
  return (
    <>
      <Field
        label="title"
        name="title"
        optional
        defaultValue={entry?.title ?? ""}
        placeholder="relaxed ivory tailoring"
      />
      <Select
        label="where it came from"
        name="source_type"
        options={SOURCE_OPTIONS}
        defaultValue={entry?.source_type ?? "manual"}
      />
      <Field
        label="link"
        name="source_url"
        type="url"
        inputMode="url"
        optional
        defaultValue={entry?.source_url ?? ""}
        placeholder="https://"
      />
      <TextArea
        label="notes"
        name="description"
        optional
        defaultValue={entry?.description ?? ""}
        hint="The shape, the colours, or what makes it work."
      />
      <Field
        label="style tags"
        name="aesthetic_tags"
        optional
        defaultValue={entry?.aesthetic_tags.join(", ") ?? ""}
        hint="Separate tags with commas, such as minimalist, soft tailoring."
      />
      <Field
        label="occasion tags"
        name="occasion_tags"
        optional
        defaultValue={entry?.occasion_tags.join(", ") ?? ""}
        hint="Separate tags with commas, such as office, dinner."
      />
    </>
  );
}

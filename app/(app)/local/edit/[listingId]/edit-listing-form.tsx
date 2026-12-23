"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Field, PageHeader, PillButton } from "@/components/garderobe";
import { FormPage } from "@/components/garderobe/templates";
import { useSafetyGate, type SafetyRecord } from "@/components/garderobe/local-threads/safety-gate";
import type { Listing, ListingDetail, UpdateListingInput } from "@/lib/backend/schemas";
import { showAppToast } from "@/lib/ui/app-toast";
import { updateListingAction } from "../../actions";
import { ListingFields, useListingFields } from "../../list/[garmentId]/listing-fields";
import { LivePriceGuide } from "../../list/[garmentId]/live-price-guide";
import { PhotoPicker } from "../../list/[garmentId]/photo-picker";
import { useListingPhotos } from "../../list/[garmentId]/use-listing-photos";

export type EditListingFormProps = {
  listing: Listing;
  editing: NonNullable<ListingDetail["editing"]>;
  safety: SafetyRecord;
};

/** Only what differs is sent, so a change made in another window is not undone by this one. */
function whatChanged(before: UpdateListingInput, after: UpdateListingInput): UpdateListingInput {
  return Object.fromEntries(
    Object.entries(after).filter(
      ([name, value]) => JSON.stringify(value) !== JSON.stringify(before[name as keyof UpdateListingInput])
    )
  );
}

export function EditListingForm({ listing, editing, safety }: EditListingFormProps) {
  const router = useRouter();
  const gate = useSafetyGate(safety);
  const page = `/local/${listing.id}` as const;
  const name = listing.title.toLowerCase();
  // These photos are on a public listing already, so they need no copy without a location.
  const photos = useListingPhotos(
    listing.piece_id ?? listing.id,
    editing.photos.map((photo) => ({ path: photo.uri, url: photo.url ?? "", needsCopy: false }))
  );
  const fields = useListingFields({
    askCents: listing.ask_cents,
    condition: listing.condition,
    size: listing.size ?? "",
    description: listing.description,
    negotiable: listing.negotiable,
    showWearCount: editing.show_wear_count
  });
  const { values } = fields;
  const [title, setTitle] = useState(listing.title);
  const [brand, setBrand] = useState(listing.brand ?? "");
  const [titleError, setTitleError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    const required = fields.check();
    const missingTitle = !title.trim();
    setTitleError(missingTitle ? "Give the piece a name." : null);
    if (!required || missingTitle) return;

    setSaving(true);
    try {
      const paths = await photos.collect();
      if (!paths) return setSaving(false);
      const changes = whatChanged(
        {
          title: listing.title,
          brand: listing.brand,
          ask_cents: listing.ask_cents,
          condition: listing.condition ?? undefined,
          negotiable: listing.negotiable,
          description: listing.description,
          size: listing.size,
          show_wear_count: editing.show_wear_count,
          photo_uris: editing.photos.map((photo) => photo.uri)
        },
        {
          title: title.trim(),
          brand: brand.trim() || null,
          ask_cents: required.askCents,
          condition: required.condition,
          negotiable: values.negotiable,
          description: values.description.trim(),
          size: values.size.trim() || null,
          show_wear_count: values.showWearCount,
          photo_uris: paths
        }
      );
      if (!Object.keys(changes).length) return router.push(page);
      const result = await gate.run(() => updateListingAction(listing.id, changes));
      if (result?.status === "success") {
        // The button stays busy until the listing opens, so it cannot be pressed twice.
        showAppToast({ message: "your changes are up" });
        router.push(page);
        return;
      }
      if (result) setError(result.message);
    } catch {
      setError("Garderobe could not be reached. Your changes are still here, so try again.");
    }
    setSaving(false);
  };

  return (
    <>
      <FormPage
        form={{ onSubmit: submit, noValidate: true }}
        header={
          <PageHeader
            back={{ href: page, label: name }}
            title="edit your listing"
            summary="Buyers see the changes straight away. Any offers you already have stay as they are."
          />
        }
        error={error}
        actions={
          <PillButton type="submit" fullWidth={false} pending={saving} pendingLabel="saving">
            save changes
          </PillButton>
        }
        aside={
          listing.piece_id ? (
            <LivePriceGuide
              garmentId={listing.piece_id}
              condition={values.condition}
              askCents={values.askCents}
              paused={saving}
            />
          ) : undefined
        }
      >
        <PhotoPicker
          photos={photos.photos}
          problem={photos.problem}
          onAdd={photos.add}
          onToggle={photos.toggle}
          onRetry={photos.retry}
        />
        <Field
          label="name"
          maxLength={200}
          autoComplete="off"
          value={title}
          error={titleError}
          onChange={(event) => {
            setTitle(event.target.value);
            setTitleError(null);
          }}
        />
        <Field
          label="brand"
          optional
          maxLength={120}
          autoComplete="off"
          value={brand}
          onChange={(event) => setBrand(event.target.value)}
        />
        <ListingFields fields={fields} wearCount={listing.wear_count} />
      </FormPage>
      {gate.dialogs}
    </>
  );
}

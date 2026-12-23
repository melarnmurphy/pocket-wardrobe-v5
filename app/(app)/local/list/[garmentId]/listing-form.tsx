"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PageHeader, PillButton } from "@/components/garderobe";
import { FormPage } from "@/components/garderobe/templates";
import { useSafetyGate, type SafetyRecord } from "@/components/garderobe/local-threads/safety-gate";
import { showAppToast } from "@/lib/ui/app-toast";
import { createListingAction } from "../../actions";
import { ListingFields, useListingFields } from "./listing-fields";
import { LivePriceGuide } from "./live-price-guide";
import { PhotoPicker } from "./photo-picker";
import { useListingPhotos, type WardrobePhoto } from "./use-listing-photos";

export type ListingFormProps = {
  piece: { id: string; name: string; size: string | null; wearCount: number };
  suburb: string;
  photos: WardrobePhoto[];
  safety: SafetyRecord;
};

export function ListingForm({ piece, suburb, photos: wardrobePhotos, safety }: ListingFormProps) {
  const router = useRouter();
  const gate = useSafetyGate(safety, {
    onArrival: true,
    onLeave: () => router.push(`/wardrobe/${piece.id}`)
  });
  const photos = useListingPhotos(piece.id, wardrobePhotos);
  const fields = useListingFields({
    askCents: null,
    condition: null,
    size: piece.size ?? "",
    description: "",
    negotiable: true,
    showWearCount: true
  });
  const { values } = fields;
  const [error, setError] = useState<string | null>(null);
  const [listing, setListing] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (listing) return;

    setError(null);
    const required = fields.check();
    if (!required) return;

    setListing(true);
    try {
      const paths = await photos.collect();
      if (!paths) return setListing(false);
      const result = await gate.run(() =>
        createListingAction({
          garment_id: piece.id,
          ask_cents: required.askCents,
          condition: required.condition,
          negotiable: values.negotiable,
          description: values.description.trim(),
          size: values.size.trim() || null,
          show_wear_count: values.showWearCount,
          photo_uris: paths
        })
      );
      if (result?.status === "success") {
        // The button stays busy until the listing opens, so it cannot be pressed twice.
        showAppToast({ message: `${piece.name} is up for sale nearby` });
        router.push(`/local/${result.listingId}`);
        return;
      }
      if (result) setError(result.message);
    } catch {
      setError("Garderobe could not be reached. Your details are still here, so try again.");
    }
    setListing(false);
  };

  return (
    <>
      <FormPage
        form={{ onSubmit: submit, noValidate: true }}
        header={
          <PageHeader
            back={{ href: `/wardrobe/${piece.id}`, label: piece.name }}
            title="sell it nearby"
            summary={`People around ${suburb.toLowerCase()} will see it. It stays in your wardrobe until you hand it over.`}
          />
        }
        error={error}
        actions={
          <PillButton type="submit" fullWidth={false} pending={listing} pendingLabel="putting it up">
            put it up for sale
          </PillButton>
        }
        aside={
          <>
            <LivePriceGuide garmentId={piece.id} condition={values.condition} askCents={values.askCents} paused={listing} />
            <p className="text-body text-slate">
              You meet the buyer and are paid directly, in cash or by PayID. Garderobe never handles the money and never
              takes a cut.
            </p>
          </>
        }
      >
        <PhotoPicker
          photos={photos.photos}
          problem={photos.problem}
          onAdd={photos.add}
          onToggle={photos.toggle}
          onRetry={photos.retry}
        />
        <ListingFields fields={fields} wearCount={piece.wearCount} />
      </FormPage>
      {gate.dialogs}
    </>
  );
}

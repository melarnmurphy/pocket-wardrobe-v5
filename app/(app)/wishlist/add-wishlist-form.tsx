"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, FieldError, MoneyField, PillButton } from "@/components/garderobe";
import { addWishlistItemAction, resolveWishlistUrlAction } from "./actions";

export function AddWishlistForm() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [priceCents, setPriceCents] = useState<number | null>(null);
  // MoneyField keeps its own text, so a new key hands it a price read from a link.
  const [priceFieldKey, setPriceFieldKey] = useState(0);
  const [category, setCategory] = useState("");
  const [colour, setColour] = useState("");
  const [isResolving, setIsResolving] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function replacePrice(cents: number | null) {
    setPriceCents(cents);
    setPriceFieldKey((key) => key + 1);
  }

  async function handleResolve() {
    if (!url.trim()) return;
    setIsResolving(true);
    setError(null);
    const result = await resolveWishlistUrlAction(url.trim());
    setIsResolving(false);
    if (result.status === "error") {
      setError(result.message);
      return;
    }
    if (result.title) setTitle(result.title);
    if (result.priceCents !== null) replacePrice(result.priceCents);
    if (result.category) setCategory(result.category);
    if (result.colour) setColour(result.colour);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setError(null);

    const result = await addWishlistItemAction({
      title: title || url,
      source_url: url || null,
      price_cents: priceCents,
      currency: "AUD",
      category: category || null,
      colour_family: colour || null,
      watch_price: true
    });
    setIsSubmitting(false);

    if (result.status === "error") {
      setError(result.message);
      return;
    }

    setUrl("");
    setTitle("");
    replacePrice(null);
    setCategory("");
    setColour("");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-s20">
      <div className="flex items-end gap-s8">
        <Field
          label="product link"
          type="url"
          inputMode="url"
          placeholder="https://"
          className="min-w-0 flex-1"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
        />
        <PillButton
          type="button"
          variant="secondary"
          size="compact"
          fullWidth={false}
          onClick={handleResolve}
          disabled={!url.trim()}
          pending={isResolving}
          pendingLabel="reading"
        >
          read it
        </PillButton>
      </div>
      <Field label="name" value={title} onChange={(event) => setTitle(event.target.value)} />
      <Field label="category" optional value={category} onChange={(event) => setCategory(event.target.value)} />
      <MoneyField
        key={priceFieldKey}
        label="price"
        optional
        defaultValueCents={priceCents}
        onChangeCents={setPriceCents}
      />
      {error ? <FieldError>{error}</FieldError> : null}
      <PillButton type="submit" size="compact" pending={isSubmitting} pendingLabel="saving">
        save it
      </PillButton>
    </form>
  );
}

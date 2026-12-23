"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Chip, Field } from "@/components/garderobe";
import { saveSuburbAction, searchSuburbsAction } from "@/app/local/actions";
import type { Suburb } from "@/lib/backend/schemas";

const TYPING_PAUSE_MS = 200;

/** Suburbs that match what has been typed, asked for once the typing pauses. */
export function useSuburbSearch(query: string) {
  const [found, setFound] = useState<{ query: string; suburbs: Suburb[]; error: string | null } | null>(null);

  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      const result = await searchSuburbsAction(query).catch(() => null);
      if (!current) return;
      setFound(
        result?.status === "success"
          ? { query, suburbs: result.suburbs, error: null }
          : { query, suburbs: [], error: result?.message ?? "We could not look up suburbs just now. Try again." }
      );
    }, query ? TYPING_PAUSE_MS : 0);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query]);

  return found;
}

/** Sets the person's own suburb where they are, rather than sending them to their account. */
export function SuburbPicker({ onSaved }: { onSaved?: (suburb: string) => void }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const found = useSuburbSearch(query);

  const pick = (suburb: Suburb) => {
    setPicked(suburb.name);
    setError(null);
    startSaving(async () => {
      const result = await saveSuburbAction(suburb.name).catch(() => null);
      if (result?.status !== "success") {
        setError(result?.message ?? "We could not save your suburb. Try again.");
        return;
      }
      onSaved?.(suburb.name);
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-s20">
      <Field
        label="your suburb"
        placeholder="norwood or 5067"
        autoComplete="off"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        error={error ?? found?.error}
      />
      <div role="group" aria-label="matching suburbs" aria-busy={saving || undefined} className="flex flex-wrap gap-s8">
        {found?.suburbs.map((suburb) => (
          <Chip
            key={`${suburb.name}-${suburb.postcode}`}
            type="button"
            pressed={picked === suburb.name}
            disabled={saving && picked !== suburb.name}
            onClick={() => pick(suburb)}
          >
            {suburb.name.toLowerCase()} {suburb.postcode}
          </Chip>
        ))}
      </div>
      {found && !found.error && !found.suburbs.length ? (
        <p role="status" className="text-body text-slate">
          Local selling has not reached “{found.query}” yet. Try the nearest larger suburb.
        </p>
      ) : null}
    </div>
  );
}

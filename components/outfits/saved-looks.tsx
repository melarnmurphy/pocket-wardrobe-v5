"use client";

import Link from "next/link";
import type { Route } from "next";
import { startTransition, useActionState, useState } from "react";
import { deleteOutfitAction } from "@/app/outfits/actions";
import { CutoutTile, Dialog, EmptyState, PillLink, TextLink } from "@/components/garderobe";
import { CardGrid } from "@/components/garderobe/templates";
import { isCentredRole } from "@/components/outfits/look-pieces";
import type { OutfitWithItems } from "@/lib/domain/outfits";
import { coverPieces } from "@/lib/domain/outfits/cover-pieces";
import { readOutfitExplanation } from "@/lib/domain/outfits/explanation";
import { MARKET_TIME_ZONE } from "@/lib/domain/market-time";
import { showAppToast } from "@/lib/ui/app-toast";

const IDLE = { status: "idle" as const, message: null as string | null };

/** Every saved look, newest first. */
export function SavedLooks({ outfits, besidePlanner = false }: { outfits: OutfitWithItems[]; besidePlanner?: boolean }) {
  if (!outfits.length && besidePlanner) {
    return <p className="text-body text-slate">None yet. Plan a day and save the look, and it will wait for you here.</p>;
  }

  if (!outfits.length) {
    return (
      <EmptyState
        as="h3"
        title="no saved looks yet"
        description="Plan a day and save the look, and it will wait for you here."
        action={
          <PillLink href="/outfits" variant="secondary" fullWidth={false}>
            plan the week
          </PillLink>
        }
      />
    );
  }

  return (
    <CardGrid columns={3}>
      {outfits.map((outfit) => (
        <SavedLook key={outfit.id} outfit={outfit} />
      ))}
    </CardGrid>
  );
}

function SavedLook({ outfit }: { outfit: OutfitWithItems }) {
  const [isAsking, setIsAsking] = useState(false);
  const [isGone, setIsGone] = useState(false);
  const [, remove, isRemoving] = useActionState(async (previous: typeof IDLE, formData: FormData) => {
    const result = await deleteOutfitAction(previous, formData);
    setIsAsking(false);
    if (result.status === "success") {
      setIsGone(true);
      showAppToast({ tone: "success", message: result.message || "The look is deleted." });
    } else if (result.message) {
      showAppToast({ tone: "error", message: result.message });
    }
    return IDLE;
  }, IDLE);

  if (isGone) return null;

  const name = outfit.title?.trim() || "a look";
  const reason = readOutfitExplanation(outfit.explanation_json).insights[0];
  const count = outfit.items.length;

  function confirmDelete() {
    const formData = new FormData();
    formData.set("outfit_id", outfit.id);
    startTransition(() => remove(formData));
  }

  return (
    <article className="min-w-0">
      <Link href={`/outfits/${outfit.id}` as Route} className="group/look block rounded-tile">
        <div className="grid grid-cols-2 gap-s4">
          {coverPieces(outfit.items).map((item, index) =>
            item ? (
              <CutoutTile
                key={item.id}
                src={item.garment.preview_url ?? null}
                alt=""
                centre={isCentredRole(item.role)}
                sizes="(min-width: 768px) 180px, 22vw"
              />
            ) : (
              <div key={index} className="aspect-[.78] rounded-tile bg-paper" />
            )
          )}
        </div>
        <h3 className="pt-s14 text-item text-ink group-hover/look:text-oxblood">{name}</h3>
        <p className="pt-s4 text-meta text-ink-meta">
          {[`${count} ${count === 1 ? "piece" : "pieces"}`, formatSavedDate(outfit.created_at)]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </Link>
      {reason ? <p className="line-clamp-2 pt-s8 text-body text-slate">{reason.body}</p> : null}
      <TextLink type="button" className="h-11!" onClick={() => setIsAsking(true)} aria-label={`delete ${name}`}>
        delete
      </TextLink>
      <Dialog
        open={isAsking}
        onClose={() => setIsAsking(false)}
        onConfirm={confirmDelete}
        title={`delete ${name}?`}
        description="This removes the look, including from your calendar. The pieces stay in your wardrobe."
        confirmLabel="delete"
        confirmPending={isRemoving}
        confirmPendingLabel="deleting"
      />
    </article>
  );
}

/** One time zone, so the server and the browser write the same date. */
function formatSavedDate(createdAt: string | undefined): string | null {
  return createdAt
    ? new Date(createdAt).toLocaleDateString("en-AU", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: MARKET_TIME_ZONE
      })
    : null;
}

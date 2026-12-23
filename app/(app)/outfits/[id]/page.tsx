import { pieceName } from "@/lib/domain/wardrobe/insights";
import { startingPlacement } from "@/lib/domain/outfits/placement";
import { notFound } from "next/navigation";
import { getOutfitById } from "@/lib/domain/outfits/service";
import { listWearEventsForOutfit } from "@/lib/domain/wear-events/service";
import { listWardrobeGarments } from "@/lib/domain/wardrobe/service";
import { AuthenticationError } from "@/lib/auth";
import { AuthRequiredCard } from "@/components/auth-required-card";
import { BackLink, CutoutTile, HairlineListRow, LookCanvas, StoredImage, Tag } from "@/components/garderobe";
import { DetailPage, PageSection } from "@/components/garderobe/templates";
import { MARKET_TIME_ZONE } from "@/lib/domain/market-time";
import { formatDressCode } from "@/lib/domain/outfits/planner-occasion";
import { saveOutfitPlacementsAction } from "@/app/outfits/actions";
import { readOutfitExplanation } from "@/lib/domain/outfits/explanation";
import { signGarmentImagePaths } from "@/lib/domain/wardrobe/signed-urls";
import { createClient } from "@/lib/supabase/server";

/** One look: what was worn and when, with the pieces on a canvas. */
export default async function LookDetailPage({ params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const [outfit, wearDates, garments] = await Promise.all([
      getOutfitById(id),
      listWearEventsForOutfit(id),
      listWardrobeGarments()
    ]);

    if (!outfit) {
      notFound();
    }

    const previewByGarmentId = new Map<string, string | null>();
    for (const garment of garments) {
      previewByGarmentId.set(garment.id as string, garment.preview_url);
    }

    const pieces = outfit.items.map((item, index) => {
      const start = startingPlacement(index, outfit.items.length);
      return {
        garmentId: item.garment_id,
        category: item.garment.category,
        previewUrl: previewByGarmentId.get(item.garment_id) ?? null,
        x: item.placement_x ?? start.x,
        y: item.placement_y ?? start.y,
        z: item.placement_z ?? index,
        scale: item.placement_scale ?? 1,
        rotation: item.placement_rotation ?? 0
      };
    });
    const { firedRules, insights } = readOutfitExplanation(outfit.explanation_json);
    const provenance = outfit.explanation_json?.provenance as Record<string, unknown> | null | undefined;
    const sourcePath =
      provenance && typeof provenance === "object" && !Array.isArray(provenance) &&
      typeof provenance.storage_path === "string"
        ? provenance.storage_path
        : null;
    let sourceImageUrl: string | null = null;
    if (sourcePath) {
      const supabase = await createClient();
      const signed = await signGarmentImagePaths(supabase, outfit.user_id, [sourcePath]);
      sourceImageUrl = signed.get(sourcePath) ?? null;
    }
    const garmentLabels = new Map(
      outfit.items.map((item) => [item.garment_id, pieceName(item.garment)])
    );

    async function save(
      placements: { garment_id: string; x: number; y: number; z: number; scale: number; rotation: number }[]
    ) {
      "use server";
      return saveOutfitPlacementsAction(id, placements);
    }

    const name = outfit.title || "a look";
    const wornSummary = wearDates.length
      ? `worn ${wearDates.length === 1 ? "once" : `${wearDates.length} times`}`
      : "not worn yet";

    return (
      <DetailPage
        back={<BackLink href="/outfits" label="looks" />}
        media={
          sourceImageUrl ? (
            <figure>
              <StoredImage
                src={sourceImageUrl}
                alt={`the photo ${name} came from`}
                width={1200}
                height={900}
                sizes="(min-width: 768px) 58vw, 100vw"
                priority
                className="max-h-[620px] w-full rounded-tile bg-paper object-contain"
              />
              <figcaption className="pt-s8 text-meta text-ink-meta">
                the photo you added, with {outfit.items.length} {outfit.items.length === 1 ? "piece" : "pieces"} found in it
              </figcaption>
            </figure>
          ) : (
            <LookCanvas pieces={pieces} onSave={save} />
          )
        }
        summary={
          <>
            <div>
              <h1 className="text-title text-balance text-ink">{name}</h1>
              <p className="pt-s8 text-body text-slate">
                {[outfit.occasion, outfit.dress_code ? formatDressCode(outfit.dress_code) : null, wornSummary]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <div className="border-t border-line-section">
              {outfit.items.map((item, index) => (
                <HairlineListRow
                  key={item.id}
                  href={`/wardrobe/${item.garment_id}`}
                  leading={
                    <CutoutTile src={previewByGarmentId.get(item.garment_id) ?? null} alt="" sizes="52px" />
                  }
                  title={pieceName(item.garment)}
                  meta={item.role}
                  last={index === outfit.items.length - 1}
                />
              ))}
            </div>
          </>
        }
      >
        {firedRules.length || insights.length ? (
          <PageSection title="why it works">
            <ul className="max-w-reading">
              {firedRules.slice(0, 6).map((rule, index) => (
                <li key={`${rule.description}-${index}`} className="border-b border-line py-s14 first:pt-0 last:border-b-0">
                  <p className="text-item text-ink">{rule.description}</p>
                  <p className="pt-s4 text-meta text-ink-meta">
                    {rule.garment_ids.map((garmentId) => garmentLabels.get(garmentId) || "piece").join(", ")}
                  </p>
                </li>
              ))}
            </ul>
            {insights.length ? (
              <dl className="grid max-w-reading gap-s20 pt-s20 md:grid-cols-2">
                {insights.map((insight) => (
                  <div key={insight.key}>
                    <dt className="text-item text-ink">{insight.title}</dt>
                    <dd className="pt-s4 text-body text-slate">{insight.body}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </PageSection>
        ) : null}

        {wearDates.length ? (
          <PageSection title="when you wore it">
            <ul className="flex flex-wrap gap-s8">
              {wearDates.slice(0, 12).map((date) => (
                <li key={date}>
                  <Tag>
                    {new Date(date).toLocaleDateString("en-AU", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      timeZone: MARKET_TIME_ZONE
                    })}
                  </Tag>
                </li>
              ))}
            </ul>
          </PageSection>
        ) : null}

        {sourceImageUrl ? (
          <PageSection title="arrange the pieces">
            <div className="max-w-xl">
              <LookCanvas pieces={pieces} onSave={save} />
            </div>
          </PageSection>
        ) : null}
      </DetailPage>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return (
        <AuthRequiredCard
          next="/outfits"
          title="sign in to see this look"
          description="Your looks are private to you. Sign in and you will come straight back here."
        />
      );
    }

    throw error;
  }
}

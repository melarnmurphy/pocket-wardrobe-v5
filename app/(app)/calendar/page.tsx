import { AuthenticationError } from "@/lib/auth";
import { marketTime } from "@/lib/domain/market-time";
import { listSavedOutfits } from "@/lib/domain/outfits/service";
import { listWardrobeGarments } from "@/lib/domain/wardrobe/service";
import { listWearEventsByDate } from "@/lib/domain/wear-events/service";
import { AuthRequiredCard } from "@/components/auth-required-card";
import { PageFrame } from "@/components/garderobe/templates";
import { OutfitCalendar } from "@/components/outfit-calendar";

export const metadata = {
  title: "Calendar · Garderobe"
};

export default async function CalendarPage() {
  try {
    const [outfits, garments, wearsByDate] = await Promise.all([
      listSavedOutfits(),
      listWardrobeGarments(),
      listWearEventsByDate()
    ]);

    const previewByGarmentId = new Map<string, string | null>();
    for (const g of garments) previewByGarmentId.set(g.id as string, g.preview_url);

    const enriched = outfits.map((o) => ({
      ...o,
      items: o.items.map((it) => ({
        ...it,
        garment: {
          ...it.garment,
          preview_url:
            previewByGarmentId.get(it.garment.id) ?? it.garment.preview_url ?? null
        }
      }))
    }));

    return (
      <PageFrame>
        <OutfitCalendar outfits={enriched} todayKey={marketTime(new Date()).dateIso} wearsByDate={wearsByDate} />
      </PageFrame>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return (
        <AuthRequiredCard
          next="/calendar"
          title="sign in to see your calendar"
          description="What you wore and what you plan to wear are private to you. Sign in and you will come straight back here."
        />
      );
    }
    throw error;
  }
}

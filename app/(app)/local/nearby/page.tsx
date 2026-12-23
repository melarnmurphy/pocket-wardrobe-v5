import type { Metadata } from "next";
import { PageHeader } from "@/components/garderobe";
import { PageFrame } from "@/components/garderobe/templates";
import { SuburbPicker } from "@/components/garderobe/local-threads/suburb-picker";
import { searchNearbyListings } from "@/lib/backend";
import { getOrCreateProfile } from "@/lib/domain/profile/service";
import { describeLoadFailure } from "../load-failure";
import { readFilters, toNearbyQuery } from "./filters";
import { sortByFinishesALook } from "./finishes-a-look";
import { NearbyScreen } from "./nearby-screen";

export const metadata: Metadata = { title: "Nearby · Garderobe" };

type NearbyPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Pieces for sale around the viewer's own suburb. */
export default async function NearbyPage({ searchParams }: NearbyPageProps) {
  const filters = readFilters(await searchParams);

  try {
    // Only the first visit needs the saved distance. After that it is in the address.
    const savedRadiusKm = filters.radiusKm ?? (await getOrCreateProfile()).radius_km;
    const result = await searchNearbyListings(toNearbyQuery(filters, savedRadiusKm));

    if (!result.centre) {
      return (
        <PageFrame width="reading">
          <PageHeader
            title="nearby"
            summary="Choose your suburb to see what people around you are selling. Only the suburb is used, never an address."
          />
          <div className="pt-s32">
            <SuburbPicker />
          </div>
        </PageFrame>
      );
    }

    if (filters.sort !== "finishes a look") return <NearbyScreen result={result} filters={filters} />;
    // The ranking covers one page, so there is no next page in the same order.
    const listings = await sortByFinishesALook(result.listings);
    return <NearbyScreen result={{ ...result, listings, next_offset: null }} filters={filters} />;
  } catch (error) {
    return describeLoadFailure(error, {
      next: "/local/nearby",
      signedOutTitle: "sign in to see what is nearby",
      what: "nearby pieces"
    });
  }
}

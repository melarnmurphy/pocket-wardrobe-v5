import type { Metadata } from "next";
import { listMyListings } from "@/lib/backend";
import { describeLoadFailure } from "../load-failure";
import { MyListingsScreen } from "./my-listings-screen";
import { readShelf, toMineQuery } from "./shelves";

export const metadata: Metadata = { title: "My listings · Garderobe" };

type MyListingsPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Everything the person has put up for sale, in any state. */
export default async function MyListingsPage({ searchParams }: MyListingsPageProps) {
  const shelf = readShelf((await searchParams).show);

  try {
    return <MyListingsScreen result={await listMyListings(toMineQuery(shelf))} shelf={shelf} />;
  } catch (error) {
    return describeLoadFailure(error, {
      next: "/local/mine",
      signedOutTitle: "sign in to see your listings",
      what: "your listings"
    });
  }
}

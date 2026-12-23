import type { Metadata } from "next";
import { Catalogue } from "./catalogue";

export const metadata: Metadata = {
  title: "Garderobe template set",
  description: "Every Garderobe token, primitive and page template, with its states and props.",
  robots: { index: false, follow: false }
};

export default function GarderobePrimitivesPage() {
  return <Catalogue />;
}

import type { Metadata } from "next";
import { ErrorState, PillLink } from "@/components/garderobe";
import { PageFrame } from "@/components/garderobe/templates";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false }
};

export default function NotFound() {
  return (
    <PageFrame>
      <ErrorState
        as="h1"
        title="nothing is hanging here"
        description="The page may have moved, or the piece may have sold and been taken down."
        action={
          <>
            <PillLink href="/wardrobe" fullWidth={false}>
              go to the wardrobe
            </PillLink>
            <PillLink href="/nearby" variant="secondary" fullWidth={false}>
              see what is nearby
            </PillLink>
          </>
        }
      />
    </PageFrame>
  );
}

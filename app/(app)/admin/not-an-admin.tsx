import { EmptyState, PillLink } from "@/components/garderobe";
import { PageFrame } from "@/components/garderobe/templates";

/** Shown to somebody who is signed in, but is not on the list of administrators. */
export function NotAnAdmin() {
  return (
    <PageFrame>
      <EmptyState
        as="h1"
        title="this page is for the garderobe team"
        description="Your account does not have admin access. If it should, ask whoever looks after the admin list to add your email address."
        action={
          <PillLink href="/wardrobe" fullWidth={false}>
            go to my wardrobe
          </PillLink>
        }
      />
    </PageFrame>
  );
}

import { SignedOutState } from "@/components/garderobe";
import { PageFrame } from "@/components/garderobe/templates";

/** Words that describe how the app is built. A visitor never needs to read them. */
const INTERNAL_WORDS = /supabase|\brls\b|\btables?\b|authenticated|user-owned|cross-user/i;

function customerCopy(text: string) {
  return INTERNAL_WORDS.test(text) ? undefined : text;
}

/**
 * The signed-out page. Copy that names the database or the sign-in service falls
 * back to the standard wording.
 */
export function AuthRequiredCard({ next, title, description }: { next: string; title: string; description: string }) {
  return (
    <PageFrame>
      <SignedOutState next={next} title={customerCopy(title)} description={customerCopy(description)} />
    </PageFrame>
  );
}

"use client";

import { useState } from "react";
import { Dialog } from "@/components/garderobe/dialog";
import { FieldError } from "@/components/garderobe/field";

type ConsentDialogProps = {
  onClose: () => void;
  onAgree: () => void;
  pending: boolean;
  error: string | null;
  isTest: boolean;
};

/**
 * What a person agrees to before Stripe asks for an ID and a selfie. Render it
 * only while it is open, so the box is never ticked from an earlier visit. A
 * change to this wording needs a new ID_CHECK_CONSENT_VERSION.
 */
export function ConsentDialog({ onClose, onAgree, pending, error, isTest }: ConsentDialogProps) {
  const [agreed, setAgreed] = useState(false);

  return (
    <Dialog
      open
      onClose={onClose}
      title="check your ID with Stripe"
      description="This is optional. You can buy and sell nearby without it."
      cancelLabel="not now"
      confirmLabel="go to Stripe"
      confirmDisabled={!agreed}
      confirmPending={pending}
      confirmPendingLabel="opening"
      onConfirm={onAgree}
    >
      {isTest ? (
        <p className="mb-s14 border-l-2 border-line-control pl-s8 text-body text-ink">
          This is test mode, so do not use your real ID.
        </p>
      ) : null}
      <ul className="flex list-disc flex-col gap-s8 pl-s14 text-body text-slate marker:text-ink-meta">
        <li>
          Stripe collects a photo of your ID and a selfie. It compares the faces in them, which uses biometric
          information.
        </li>
        <li>Garderobe never receives the ID or the selfie.</li>
        <li>
          We read your date of birth from Stripe to check that you are 18 or over, and we do not keep it. If it shows
          that you are under 18, you can&apos;t buy or sell here until a later check shows otherwise.
        </li>
        <li>
          We keep the result, its date and the method. We also keep Stripe&apos;s reference, with a record of what you
          agreed to here.
        </li>
        <li>
          Once we have the result, we ask Stripe to delete the ID and the selfie. That can take Stripe several days.
        </li>
        <li>If you pass, other people see an &ldquo;ID checked&rdquo; badge and the date of the check.</li>
        <li>
          You can remove the check from your account, and the badge goes with it. You need to wait for the result if
          Stripe is still working on it. A result that shows you are under 18 can&apos;t be removed.
        </li>
      </ul>
      <label className="mt-s14 flex min-h-11 items-start gap-s14 border-t border-line-section pt-s14 text-body text-ink">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
          className="size-5 shrink-0 accent-oxblood"
        />
        I agree to Stripe collecting my ID and a selfie, and comparing the faces in them.
      </label>
      {error ? (
        <div className="pt-s8">
          <FieldError>{error}</FieldError>
        </div>
      ) : null}
    </Dialog>
  );
}

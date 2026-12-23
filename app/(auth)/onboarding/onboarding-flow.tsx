"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FieldError, PillButton, PillLink } from "@/components/garderobe";
import { SuburbPicker } from "@/components/garderobe/account/suburb-picker";
import { searchSuburbsAction } from "@/app/account/actions";
import { completeOnboardingAction, updateSuburbAction } from "@/app/account/profile-actions";

const STEPS = ["photos", "you", "done"] as const;
type Step = (typeof STEPS)[number];

export function OnboardingFlow({
  hasGarments,
  suburb,
  topsSize
}: {
  hasGarments: boolean;
  suburb: string | null;
  topsSize: string | null;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(hasGarments ? "you" : "photos");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const stepNumber = STEPS.indexOf(step) + 1;

  function goTo(next: Step) {
    setErrorMessage(null);
    setStep(next);
  }

  async function saveSuburb(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    const formData = new FormData(event.currentTarget);

    setIsSaving(true);
    setErrorMessage(null);
    const result = await updateSuburbAction(String(formData.get("suburb") ?? ""));
    setIsSaving(false);
    if (result.status === "error") {
      setErrorMessage(result.message ?? "We could not save your suburb. Try again.");
      return;
    }
    goTo("done");
  }

  async function finish() {
    setIsSaving(true);
    setErrorMessage(null);
    const result = await completeOnboardingAction();
    if (result.status === "error") {
      setErrorMessage(result.message ?? "We could not finish setting up your account. Try again.");
      setIsSaving(false);
      return;
    }
    router.push("/wardrobe");
  }

  return (
    <div className="max-w-[520px] pt-s46">
      <div className="flex gap-s4 pb-s32" role="img" aria-label={`Step ${stepNumber} of ${STEPS.length}`}>
        {STEPS.map((value, index) => (
          <div key={value} className={`h-[3px] flex-1 rounded-pill ${index < stepNumber ? "bg-oxblood" : "bg-line-section"}`} />
        ))}
      </div>

      {step === "photos" ? (
        <>
          <StepIntro title="start with a few pieces">
            Photograph a handful of things you wear often. Nothing enters your wardrobe until you review and confirm it.
          </StepIntro>
          <div className="flex flex-col gap-s8 pt-s32">
            <PillLink href="/wardrobe/batch/new">choose photos</PillLink>
            <PillButton type="button" variant="secondary" onClick={() => goTo("you")}>
              skip for now
            </PillButton>
          </div>
        </>
      ) : null}

      {step === "you" ? (
        <>
          <StepIntro title="your suburb">
            This is where nearby listings are measured from, and it is never a street or a number. Other people see it on
            anything you list. They also see it on your profile, unless you turn that off in your account.
          </StepIntro>
          <form className="flex flex-col gap-s20 pt-s32" onSubmit={saveSuburb}>
            <SuburbPicker searchAction={searchSuburbsAction} defaultValue={suburb} />
            {errorMessage ? <FieldError>{errorMessage}</FieldError> : null}
            <div className="flex flex-col gap-s8">
              <PillButton type="submit" pending={isSaving} pendingLabel="saving">
                continue
              </PillButton>
              <PillButton type="button" variant="secondary" onClick={() => goTo("done")}>
                skip for now
              </PillButton>
            </div>
          </form>
        </>
      ) : null}

      {step === "done" ? (
        <>
          <StepIntro title="you're set up">
            Add more pieces whenever you like, and the wardrobe fills in as you go.
            {topsSize ? "" : " You can add sizes from your account any time."}
          </StepIntro>
          <div className="flex flex-col gap-s14 pt-s32">
            {errorMessage ? <FieldError>{errorMessage}</FieldError> : null}
            <PillButton type="button" onClick={finish} pending={isSaving} pendingLabel="opening your wardrobe">
              go to my wardrobe
            </PillButton>
          </div>
        </>
      ) : null}
    </div>
  );
}

function StepIntro({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <h1 className="text-title text-balance text-ink">{title}</h1>
      <p className="pt-s14 text-body text-slate">{children}</p>
    </>
  );
}

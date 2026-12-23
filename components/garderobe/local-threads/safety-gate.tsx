"use client";

import { useRef, useState, type ReactNode } from "react";
import { AgeBlockedDialog, AgeCheckDialog } from "@/components/garderobe/local-threads/age-check-dialog";
import { SafetyBriefDialog } from "@/components/garderobe/local-threads/safety-brief-dialog";
import { confirmAgeAction, declineAgeAction, markSafetyBriefSeenAction } from "@/app/local/actions";
import type { ActionResult } from "@/app/local/action-result";
import { showAppToast } from "@/lib/ui/app-toast";

export type SafetyRecord = {
  ageConfirmed: boolean;
  ageDeclined: boolean;
  briefSeen: boolean;
};

type Step = "age" | "brief" | "blocked" | null;

type SafetyGateOptions = {
  /** Asks on arrival, for a page whose whole purpose needs the answers. */
  onArrival?: boolean;
  /** Called when a question asked on arrival is closed or refused. */
  onLeave?: () => void;
};

function firstStep({ ageConfirmed, ageDeclined, briefSeen }: SafetyRecord): Step {
  if (ageDeclined) return "blocked";
  if (!ageConfirmed) return "age";
  return briefSeen ? null : "brief";
}

/**
 * The two questions that come before a person first arranges to meet a
 * stranger: whether they are 18 or over, and the safety brief. Browsing,
 * declining, cancelling, reporting and blocking never go through here.
 *
 * `run` performs an action once the questions are answered. The API has the
 * last word on age, so when it answers `age_check_required` the question is
 * asked and the same action runs again. When it answers `age_restricted`, its
 * own reason is shown and nothing is asked, because an answer would not change
 * what an ID check or a birth date has already shown. The form that called `run` stays
 * mounted throughout, so nothing typed is lost. It resolves to null when the
 * person closes the question or is not old enough.
 *
 * Every trading action passes through this one hook, so a stronger check can
 * replace the age question here without any screen changing.
 */
export function useSafetyGate(record: SafetyRecord, { onArrival = false, onLeave }: SafetyGateOptions = {}) {
  const [answers, setAnswers] = useState(record);
  const [step, setStep] = useState<Step>(() => (onArrival ? firstStep(record) : null));
  const [saving, setSaving] = useState<"yes" | "no" | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const waiting = useRef<((passed: boolean) => void) | null>(null);

  const ask = (next: Exclude<Step, null>) =>
    new Promise<boolean>((resolve) => {
      waiting.current?.(false);
      waiting.current = resolve;
      setStep(next);
    });

  const answer = (passed: boolean) => {
    const resolve = waiting.current;
    waiting.current = null;
    if (resolve) {
      setStep(null);
      resolve(passed);
    } else if (passed) {
      setStep(step === "age" && !answers.briefSeen ? "brief" : null);
    } else {
      onLeave?.();
    }
  };

  const pass = async (current: SafetyRecord): Promise<boolean> => {
    if (current.ageDeclined) return ask("blocked");
    if (!current.ageConfirmed && !(await ask("age"))) return false;
    return current.briefSeen || ask("brief");
  };

  async function run<Result extends ActionResult>(action: () => Promise<Result>): Promise<Result | null> {
    if (!(await pass(answers))) return null;
    let result = await action();
    if (result.status === "error" && result.code === "age_check_required") {
      if (!(await ask("age"))) return null;
      result = await action();
    }
    if (result.status === "error" && result.code === "age_restricted") {
      setRefusal(result.message);
      await ask("blocked");
      setRefusal(null);
      return null;
    }
    return result;
  }

  const save = async (which: "yes" | "no", work: () => Promise<void>, done: () => void) => {
    setSaving(which);
    try {
      await work();
      done();
    } catch {
      showAppToast({ message: "We could not save that answer. Try again.", tone: "error" });
    } finally {
      setSaving(null);
    }
  };

  const dialogs: ReactNode = (
    <>
      <AgeCheckDialog
        open={step === "age"}
        saving={saving === "yes"}
        onClose={() => answer(false)}
        onConfirmAdult={() =>
          save("yes", confirmAgeAction, () => {
            setAnswers((current) => ({ ...current, ageConfirmed: true, ageDeclined: false }));
            answer(true);
          })
        }
        onDeclineUnderage={() =>
          save("no", declineAgeAction, () => {
            setAnswers((current) => ({ ...current, ageConfirmed: false, ageDeclined: true }));
            // The same promise stays open until the explanation is closed.
            setStep("blocked");
          })
        }
      />
      <SafetyBriefDialog
        open={step === "brief"}
        onAcknowledge={() => {
          setAnswers((current) => ({ ...current, briefSeen: true }));
          answer(true);
          // A reminder that fails to save is shown again next time, which does no harm.
          markSafetyBriefSeenAction().catch(() => {});
        }}
      />
      <AgeBlockedDialog open={step === "blocked"} reason={refusal} onDismiss={() => answer(false)} />
    </>
  );

  return { run, dialogs };
}

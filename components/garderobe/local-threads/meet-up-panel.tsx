"use client";

import { useId, useState } from "react";
import { Field } from "@/components/garderobe";
import { IdCheckedBadge } from "@/components/garderobe/identity/id-checked-badge";
import type { HandoverPlan } from "@/app/local/action-result";
import type { HandoverState, ThreadDetail } from "@/lib/backend/schemas";
import { fromAdelaideFields, toAdelaideFields } from "./adelaide-time";
import { FormPanel, NOT_READY, type PanelOutcome } from "./form-panel";
import { SafetyPoints } from "./safety-brief-dialog";
import { useSuburbSearch } from "./suburb-picker";

type MeetUpPanelProps = {
  open: boolean;
  counterpartName: string;
  /** Their optional ID check. Somebody without one is not mentioned at all. */
  counterpartCheck?: Pick<ThreadDetail["counterpart"], "id_checked_on" | "id_check_mode">;
  /** The plan being changed, whose details fill the form. */
  current?: { place_name: string; place_suburb: string; place_note: string | null; at: string; state: HandoverState } | null;
  onSubmit: (plan: HandoverPlan) => Promise<PanelOutcome>;
  onClose: () => void;
};

type Values = { place: string; suburb: string; date: string; time: string; note: string };

const REQUIRED: [keyof Values, string][] = [
  ["place", "Name the place, such as the library on the parade."],
  ["suburb", "Enter the suburb."],
  ["date", "Choose a day."],
  ["time", "Choose a time."]
];

export function MeetUpPanel(props: MeetUpPanelProps) {
  // Mounted afresh each time it opens, so that it starts from the plan as it stands then.
  return props.open ? <OpenMeetUpPanel {...props} /> : null;
}

function OpenMeetUpPanel({ counterpartName, counterpartCheck, current, onSubmit, onClose }: MeetUpPanelProps) {
  const listId = useId();
  const [values, setValues] = useState<Values>(() => ({
    place: current?.place_name ?? "",
    suburb: current?.place_suburb ?? "",
    note: current?.place_note ?? "",
    ...(current ? toAdelaideFields(new Date(current.at)) : { date: "", time: "" })
  }));
  const [errors, setErrors] = useState<Partial<Values>>({});
  const suburbs = useSuburbSearch(values.suburb)?.suburbs ?? [];

  const field = (name: keyof Values) => ({
    value: values[name],
    error: errors[name],
    autoComplete: "off",
    onChange: (event: { target: { value: string } }) => {
      const { value } = event.target;
      setValues((previous) => ({ ...previous, [name]: value }));
      setErrors((previous) => ({ ...previous, [name]: undefined }));
    }
  });

  const submit = async (): Promise<PanelOutcome> => {
    const missing = Object.fromEntries(REQUIRED.filter(([name]) => !values[name].trim()));
    const at = fromAdelaideFields(values.date, values.time);
    if (Object.keys(missing).length || !at) {
      setErrors(missing);
      return NOT_READY;
    }
    return onSubmit({
      place_name: values.place.trim(),
      place_suburb: values.suburb.trim(),
      place_note: values.note.trim() || null,
      at
    });
  };

  return (
    <FormPanel
      open
      onClose={onClose}
      title={current ? "suggest another time" : "plan a handover"}
      description={
        current?.state === "agreed"
          ? `The plan you agreed stands unless ${counterpartName} agrees to this one.`
          : current
            ? `This replaces the time that was suggested, and ${counterpartName} can agree to it or not.`
          : `${counterpartName} can agree, or suggest something else.`
      }
      submitLabel="send plan"
      pendingLabel="sending"
      onSubmit={submit}
    >
      {counterpartCheck?.id_checked_on && counterpartCheck.id_check_mode ? (
        <div className="flex flex-wrap items-center gap-s8">
          <p className="text-item text-ink">{counterpartName}</p>
          <IdCheckedBadge checkedOn={counterpartCheck.id_checked_on} mode={counterpartCheck.id_check_mode} />
        </div>
      ) : null}
      <Field
        label="meeting place"
        hint="Somewhere public and busy, never a home address."
        maxLength={160}
        {...field("place")}
      />
      <Field label="suburb" list={listId} maxLength={120} {...field("suburb")} />
      <datalist id={listId}>
        {suburbs.map((suburb) => (
          <option key={`${suburb.name}-${suburb.postcode}`} value={suburb.name} />
        ))}
      </datalist>
      <div className="grid grid-cols-2 gap-s14">
        <Field label="day" type="date" min={toAdelaideFields(new Date()).date} {...field("date")} />
        <Field label="time" type="time" step={300} {...field("time")} />
      </div>
      <Field
        label="how to find you"
        optional
        maxLength={500}
        hint="Such as: outside the front doors, in a green coat."
        {...field("note")}
      />
      <SafetyPoints />
    </FormPanel>
  );
}

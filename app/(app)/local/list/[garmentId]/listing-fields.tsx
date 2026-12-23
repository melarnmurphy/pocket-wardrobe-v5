"use client";

import { useState } from "react";
import {
  Field,
  MoneyField,
  RadioCard,
  RadioCardGroup,
  SegmentedChips,
  TextArea,
  formatWearCount
} from "@/components/garderobe";
import type { Condition } from "@/lib/backend/schemas";

const CONDITIONS: { value: Condition; description: string }[] = [
  { value: "new with tags", description: "Never worn, and the tags are still on." },
  { value: "like new", description: "Worn a little, with nothing to point out." },
  { value: "good", description: "Worn and cared for. Any marks are small." },
  { value: "worn", description: "Shows its age. Say where in the description." }
];

export type ListingValues = {
  askCents: number | null;
  condition: Condition | null;
  size: string;
  description: string;
  negotiable: boolean;
  showWearCount: boolean;
};

type Problems = { askCents?: string; condition?: string };

/** The fields that listing a piece and editing its listing share. */
export function useListingFields(initial: ListingValues) {
  const [values, setValues] = useState(initial);
  const [problems, setProblems] = useState<Problems>({});

  return {
    initial,
    values,
    problems,
    change(next: Partial<ListingValues>) {
      setValues((current) => ({ ...current, ...next }));
      setProblems((current) => ({
        askCents: "askCents" in next ? undefined : current.askCents,
        condition: "condition" in next ? undefined : current.condition
      }));
    },
    /** The two answers a listing cannot do without, or null after saying which one is missing. */
    check(): { askCents: number; condition: Condition } | null {
      const { askCents, condition } = values;
      setProblems({
        askCents: askCents === null ? "Enter your price in dollars, such as 45 or 45.50." : undefined,
        condition: condition === null ? "Choose the condition that fits best." : undefined
      });
      return askCents === null || condition === null ? null : { askCents, condition };
    }
  };
}

export function ListingFields({
  fields,
  wearCount
}: {
  fields: ReturnType<typeof useListingFields>;
  wearCount: number | null;
}) {
  const { initial, values, problems, change } = fields;

  return (
    <>
      <RadioCardGroup legend="condition" error={problems.condition}>
        {CONDITIONS.map(({ value, description }) => (
          <RadioCard
            key={value}
            name="condition"
            value={value}
            label={value}
            description={description}
            checked={values.condition === value}
            onChange={() => change({ condition: value })}
          />
        ))}
      </RadioCardGroup>
      <MoneyField
        label="your price"
        required
        defaultValueCents={initial.askCents}
        error={problems.askCents}
        onChangeCents={(askCents) => change({ askCents })}
      />
      <SegmentedChips
        legend="offers"
        value={values.negotiable ? "open" : "firm"}
        onChange={(offers) => change({ negotiable: offers === "open" })}
        options={[
          { value: "open", label: "open to offers" },
          { value: "firm", label: "price is firm" }
        ]}
      />
      <Field
        label="size"
        optional
        maxLength={40}
        autoComplete="off"
        value={values.size}
        onChange={(event) => change({ size: event.target.value })}
      />
      <TextArea
        label="description"
        optional
        maxLength={2000}
        hint="Mention marks, repairs and how it fits. Leave out your address and phone number."
        value={values.description}
        onChange={(event) => change({ description: event.target.value })}
      />
      <SegmentedChips
        legend={wearCount === null ? "how often you wore it" : `how often you wore it (${formatWearCount(wearCount)})`}
        value={values.showWearCount ? "shown" : "private"}
        onChange={(wear) => change({ showWearCount: wear === "shown" })}
        options={[
          { value: "shown", label: "show buyers" },
          { value: "private", label: "keep it private" }
        ]}
      />
    </>
  );
}

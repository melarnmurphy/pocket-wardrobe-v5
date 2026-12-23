"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, PillButton } from "@/components/garderobe";

export function SearchTrendsForm({ defaultValue }: { defaultValue: string }) {
  const router = useRouter();
  const [value, setValue] = useState(defaultValue);

  return (
    <form
      role="search"
      className="flex items-end gap-s8"
      onSubmit={(event) => {
        event.preventDefault();
        router.push(`/trends/search?q=${encodeURIComponent(value)}`);
      }}
    >
      <Field
        label="name of a trend"
        type="search"
        className="min-w-0 flex-1"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <PillButton type="submit" size="compact" fullWidth={false}>
        search
      </PillButton>
    </form>
  );
}

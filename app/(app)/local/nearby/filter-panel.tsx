"use client";

import { useState, type FormEvent } from "react";
import { Field, MoneyField, PillButton, Select, SidePanel } from "@/components/garderobe";
import type { SelectOption } from "@/components/garderobe/field";
import { CATEGORY_VALUES, SORT_VALUES, type NearbyFilters } from "./filters";

type FilterPanelProps = {
  open: boolean;
  filters: NearbyFilters;
  sortOptions: SelectOption[];
  onClose: () => void;
  onApply: (filters: NearbyFilters) => void;
};

/** The filters that need more room than a chip: category, size and the highest price. */
export function FilterPanel({ open, filters, sortOptions, onClose, onApply }: FilterPanelProps) {
  return (
    <SidePanel
      open={open}
      onClose={onClose}
      title="narrow it down"
      footer={
        <>
          <PillButton
            type="button"
            size="compact"
            variant="secondary"
            onClick={() => onApply({ ...filters, category: null, size: null, maxPriceCents: null })}
          >
            clear
          </PillButton>
          <PillButton type="submit" form="nearby-filters" size="compact">
            show pieces
          </PillButton>
        </>
      }
    >
      <FilterForm filters={filters} sortOptions={sortOptions} onApply={onApply} />
    </SidePanel>
  );
}

function FilterForm({ filters, sortOptions, onApply }: Pick<FilterPanelProps, "filters" | "sortOptions" | "onApply">) {
  const [sort, setSort] = useState(filters.sort);
  const [category, setCategory] = useState(filters.category ?? "");
  const [size, setSize] = useState(filters.size ?? "");
  const [maxPriceCents, setMaxPriceCents] = useState(filters.maxPriceCents);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onApply({ ...filters, sort, category: category || null, size: size.trim() || null, maxPriceCents });
  };

  // A category from an old link stays selectable, even when it is not one of ours.
  const categories = [...new Set([...CATEGORY_VALUES, ...(filters.category ? [filters.category] : [])])];

  return (
    <form id="nearby-filters" onSubmit={submit} className="flex flex-col gap-s32 pt-s8">
      {/* A wide screen has room for these beside the filters. */}
      <div className="lg:hidden">
        <Select
          label="sort by"
          value={sort}
          onChange={(event) => setSort(SORT_VALUES.find((value) => value === event.target.value) ?? "closest")}
          options={sortOptions}
        />
      </div>
      <Select
        label="category"
        optional
        placeholder="any category"
        value={category}
        onChange={(event) => setCategory(event.target.value)}
        options={categories.map((value) => ({ value, label: value }))}
      />
      <Field
        label="size"
        optional
        maxLength={40}
        autoComplete="off"
        hint="As the label says it, such as 10, M or 39."
        value={size}
        onChange={(event) => setSize(event.target.value)}
      />
      <MoneyField
        label="the most you would pay"
        optional
        defaultValueCents={filters.maxPriceCents}
        onChangeCents={setMaxPriceCents}
      />
    </form>
  );
}

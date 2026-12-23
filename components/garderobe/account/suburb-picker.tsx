"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Field } from "@/components/garderobe/field";
import type { SuburbSearchResult } from "@/app/account/actions";

type SuburbOption = { name: string; postcode: string };

export type SuburbPickerProps = {
  /** Finds suburbs that match what was typed. An empty search returns the first few. */
  searchAction: (query: string) => Promise<SuburbSearchResult>;
  defaultValue: string | null;
  /** True when the saved suburb has no known location, so local selling cannot use it. */
  isUnrecognised?: boolean;
  label?: string;
  name?: string;
  hint?: string;
  error?: string | null;
  optional?: boolean;
};

const DEBOUNCE_MS = 200;

/**
 * A suburb chosen from the ones that local selling covers. The input holds the
 * answer, so a suburb typed in full works without opening the list. The server
 * checks it again when the form is saved.
 */
export function SuburbPicker({
  searchAction,
  defaultValue,
  isUnrecognised = false,
  label = "suburb",
  name = "suburb",
  hint,
  error,
  optional
}: SuburbPickerProps) {
  const id = useId();
  const listId = `${id}-options`;
  const [text, setText] = useState(defaultValue ?? "");
  const [touched, setTouched] = useState(false);
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<SuburbOption[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [searchProblem, setSearchProblem] = useState<string | null>(null);
  const [searchedFor, setSearchedFor] = useState<string | null>(null);
  const searchNumber = useRef(0);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function search(query: string, delay: number) {
    const thisSearch = ++searchNumber.current;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      const result = await searchAction(query).catch(
        (): SuburbSearchResult => ({ status: "error", message: "We could not load suburbs just now. Try again shortly." })
      );
      // A slower answer to an earlier search must not replace a newer one.
      if (thisSearch !== searchNumber.current) return;
      setOptions(result.status === "success" ? result.suburbs : []);
      setSearchProblem(result.status === "error" ? result.message : null);
      setSearchedFor(query.trim());
      setActiveIndex(-1);
    }, delay);
  }

  function openList() {
    if (open) return;
    setOpen(true);
    // Everything is offered at first, because the field already holds the current suburb.
    search(touched ? text : "", 0);
  }

  function choose(option: SuburbOption) {
    searchNumber.current += 1;
    window.clearTimeout(timer.current);
    setText(option.name.toLowerCase());
    setTouched(true);
    setOpen(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        openList();
        return;
      }
      if (options.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((index) =>
        index === -1 && step === -1 ? options.length - 1 : (index + step + options.length) % options.length
      );
    } else if (event.key === "Enter" && open && options[activeIndex]) {
      event.preventDefault();
      choose(options[activeIndex]);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    }
  }

  const savedProblem =
    isUnrecognised && !touched
      ? `Local selling cannot place ${defaultValue} yet. Save it again, or choose the closest suburb from the list.`
      : null;
  const listed = open && options.length > 0;
  const noMatch = open && !searchProblem && options.length === 0 && Boolean(searchedFor);

  return (
    <div className="relative min-w-0">
      <Field
        id={id}
        label={label}
        name={name}
        hint={hint}
        optional={optional}
        error={(open ? searchProblem : null) ?? (touched ? null : error) ?? savedProblem}
        role="combobox"
        aria-expanded={listed}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={listed && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
        autoComplete="off"
        value={text}
        onClick={openList}
        onKeyDown={handleKeyDown}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          setText(event.target.value);
          setTouched(true);
          setOpen(true);
          search(event.target.value, DEBOUNCE_MS);
        }}
      />
      {/* The list hangs from the bottom of the input: the label, its gap and the 44px control. */}
      <ul
        id={listId}
        role="listbox"
        aria-label="suburbs"
        hidden={!listed}
        className="absolute inset-x-0 top-[4.75rem] z-20 max-h-64 overflow-y-auto rounded-control border border-line-control bg-cream py-s4"
      >
        {options.map((option, index) => (
          <li
            key={option.name}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === activeIndex}
            // Keeps the focus in the input, which would otherwise close the list first.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose(option)}
            onMouseEnter={() => setActiveIndex(index)}
            className={`flex min-h-11 cursor-pointer items-center justify-between gap-s14 px-3 text-item text-ink ${index === activeIndex ? "bg-paper" : ""}`}
          >
            {option.name.toLowerCase()}
            <span className="text-meta text-ink-meta">{option.postcode}</span>
          </li>
        ))}
      </ul>
      <p role="status" className={noMatch ? "pt-s8 text-meta text-ink-meta" : "sr-only"}>
        {noMatch
          ? `Local selling does not reach "${searchedFor}" yet. Try a suburb close to it.`
          : listed
            ? `${options.length} suburb${options.length === 1 ? "" : "s"} listed`
            : ""}
      </p>
    </div>
  );
}

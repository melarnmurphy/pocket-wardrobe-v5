"use client";

import { useRouter } from "next/navigation";
import type { Route } from "next";
import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { globalSearchAction } from "@/app/search-actions";
import { ModalBase } from "@/components/garderobe";
import type { SearchResult } from "@/lib/domain/search/service";

const KIND_LABEL: Record<SearchResult["kind"], string> = {
  piece: "piece",
  look: "look",
  trend: "trend",
  listing: "resale"
};

/**
 * w3c: search across pieces, looks, trends and resale. The shell has one search
 * button per breakpoint, and only one of them may answer ⌘K.
 */
export function CommandPalette({ shortcut = false }: { shortcut?: boolean }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!shortcut) return;
    function handleKeydown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    }
    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, [shortcut]);

  return (
    <>
      <button
        type="button"
        aria-label="search"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="flex size-8 items-center justify-center rounded-full text-ink hover:bg-fill max-md:size-11"
      >
        <Search size={18} strokeWidth={1.5} aria-hidden="true" />
      </button>
      {open ? <SearchDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function SearchDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  /** The results and the words they answer, so that a slow answer never sits under newer words. */
  const [found, setFound] = useState<{ query: string; results: SearchResult[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const words = query.trim();

  useEffect(() => {
    setFailed(false);
    if (words.length < 2) return;
    let current = true;
    const timeout = window.setTimeout(async () => {
      try {
        const results = await globalSearchAction(words);
        if (current) setFound({ query: words, results });
      } catch {
        if (current) setFailed(true);
      }
    }, 200);
    return () => {
      current = false;
      window.clearTimeout(timeout);
    };
  }, [words]);

  const results = words.length >= 2 && found ? found.results : [];

  return (
    <ModalBase open onClose={onClose} label="search" placement="top" initialFocusRef={inputRef} className="max-w-[480px]">
      <div className="sticky top-0 flex items-center gap-s8 border-b border-line-section bg-cream pl-s14 md:pr-s14">
        <Search size={16} strokeWidth={1.5} aria-hidden="true" className="shrink-0 text-ink-meta" />
        <input
          ref={inputRef}
          type="search"
          enterKeyHint="search"
          aria-label="search pieces, looks, trends and resale"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="pieces, looks, trends, resale"
          className="h-14 min-w-0 flex-1 bg-transparent text-base text-ink outline-none md:text-item [&::-webkit-search-cancel-button]:hidden"
        />
        <button
          type="button"
          aria-label="close"
          onClick={onClose}
          className="flex size-11 shrink-0 items-center justify-center text-ink-meta hover:text-ink md:hidden"
        >
          <X size={18} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
      <div className="px-s14">
        {results.map((result) => (
          <button
            key={`${result.kind}-${result.id}`}
            type="button"
            onClick={() => {
              onClose();
              router.push(result.href as Route);
            }}
            className="flex min-h-11 w-full items-center justify-between gap-s14 border-b border-line py-s8 text-left last:border-b-0 hover:text-oxblood"
          >
            <span className="min-w-0 truncate text-body">{result.title}</span>
            <span className="shrink-0 text-meta text-ink-meta">{KIND_LABEL[result.kind]}</span>
          </button>
        ))}
        <p role="status" className="text-body text-slate not-empty:py-s14">
          {failed
            ? "The search did not finish. Check your connection and try again."
            : found?.query === words && words.length >= 2 && !results.length
              ? "Nothing matches."
              : null}
        </p>
      </div>
    </ModalBase>
  );
}

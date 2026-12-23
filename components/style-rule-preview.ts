"use client";

import { useEffect, useState } from "react";
import type {
  SemanticSuggestionMatch,
  SupportedStyleRuleValueType
} from "@/lib/domain/style-rules/semantic-matching";

const PREVIEWABLE_TYPES: readonly string[] = ["category", "colour", "colour_family", "occasion", "season"];
const DEBOUNCE_MS = 250;

function isPreviewable(type: string): type is SupportedStyleRuleValueType {
  return PREVIEWABLE_TYPES.includes(type);
}

/**
 * Says how a typed value will be stored, such as "tee" becoming "t-shirt". It
 * asks the server once typing pauses, and says nothing when the value is kept as typed.
 */
export function useStoredValueHint(type: string, value: string): string | undefined {
  const [match, setMatch] = useState<{ typed: string; result: SemanticSuggestionMatch } | null>(null);
  const typed = value.trim();

  useEffect(() => {
    if (!isPreviewable(type) || !typed) return;

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/style-rules/normalize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type, value: typed }),
          signal: controller.signal
        });
        if (!response.ok) return;
        const payload = (await response.json()) as { match?: SemanticSuggestionMatch | null };
        if (payload.match) setMatch({ typed, result: payload.match });
      } catch {
        // The hint is a courtesy. The server makes the same match again when the rule is saved.
      }
    }, DEBOUNCE_MS);

    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [type, typed]);

  if (match?.typed !== typed || match.result.resolved === typed) return undefined;
  return match.result.method === "exact"
    ? `This is saved as "${match.result.resolved}".`
    : `This will probably be saved as "${match.result.resolved}", which is the closest match.`;
}

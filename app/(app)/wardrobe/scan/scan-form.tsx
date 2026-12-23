"use client";

import { useRef, useState, useTransition } from "react";
import { FieldError, PillButton } from "@/components/garderobe";
import { preparePhoto } from "@/lib/ui/photo";
import { scanGarmentAction, type ScanResult } from "./actions";

/** Takes one photo and answers whether the piece earns its place. */
export function ScanForm() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [isChecking, startChecking] = useTransition();

  const check = (photo: File) =>
    startChecking(async () => {
      setResult(null);
      const prepared = await preparePhoto(photo, "scan");
      if (prepared.status === "failed") {
        setResult({ status: "error", message: prepared.message });
        return;
      }
      const formData = new FormData();
      formData.append("photo", prepared.file);
      try {
        setResult(await scanGarmentAction(formData));
      } catch {
        setResult({ status: "error", message: "The photo did not reach us. Check your connection, then try again." });
      }
    });

  return (
    <div className="flex flex-col gap-s32">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        aria-label="photo of the piece"
        className="hidden"
        onChange={(event) => {
          const photo = event.target.files?.[0];
          if (photo) check(photo);
          event.target.value = "";
        }}
      />
      <PillButton type="button" pending={isChecking} pendingLabel="checking" className="self-start sm:w-auto!" onClick={() => inputRef.current?.click()}>
        {result?.status === "success" ? "check another piece" : "take or choose a photo"}
      </PillButton>

      <div aria-live="polite">
        {result?.status === "error" ? <FieldError>{result.message}</FieldError> : null}
        {result?.status === "success" ? (
          <div className="border-t border-line-section pt-s20">
            <h2 className="text-section text-ink">{result.verdict}</h2>
            <p className="pt-s8 text-body text-slate">{describe(result)}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function describe(result: Extract<ScanResult, { status: "success" }>): string {
  const piece = `${result.colour} ${result.category}`;
  if (result.verdict === "you already own this") return `Your wardrobe already has a ${piece} like it.`;
  return `This ${piece} would make ${result.unlockCount} new ${result.unlockCount === 1 ? "look" : "looks"} with what you own.`;
}

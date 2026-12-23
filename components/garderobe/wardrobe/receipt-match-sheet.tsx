"use client";

import { BottomSheet, SheetAction } from "@/components/garderobe/bottom-sheet";
import { FieldError } from "@/components/garderobe/field";

type PriceMatchCandidate = { garment_id: string; title: string | null; category: string };

type ReceiptMatchSheetProps = {
  open: boolean;
  candidates: PriceMatchCandidate[];
  onClose: () => void;
  onResolve: (garmentId: string | null) => void;
  pending: boolean;
  error: string | null;
};

/**
 * Asks which piece a price belongs to when several could match. No answer is chosen in
 * advance, because a wrong price would quietly change that piece's cost per wear.
 */
export function ReceiptMatchSheet({ open, candidates, onClose, onResolve, pending, error }: ReceiptMatchSheetProps) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={`this receipt matches ${candidates.length} pieces`}
      description="Choose the piece this price belongs to, or add it as something new."
    >
      <div aria-busy={pending} className={pending ? "pointer-events-none opacity-45" : ""}>
        {candidates.map((candidate) => (
          <SheetAction key={candidate.garment_id} onClick={() => onResolve(candidate.garment_id)}>
            {candidate.title || candidate.category}
          </SheetAction>
        ))}
        <SheetAction last onClick={() => onResolve(null)}>
          none of these, add as new
        </SheetAction>
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
    </BottomSheet>
  );
}

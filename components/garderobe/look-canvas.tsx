"use client";

import { useRef, useState } from "react";
import { FieldError } from "./field";
import { PillButton } from "./pill-button";

type CanvasPiece = {
  garmentId: string;
  category: string;
  previewUrl: string | null;
  x: number;
  y: number;
  z: number;
  scale: number;
  rotation: number;
};

type LookCanvasProps = {
  pieces: CanvasPiece[];
  onSave: (
    placements: { garment_id: string; x: number; y: number; z: number; scale: number; rotation: number }[]
  ) => Promise<{ status: "success" } | { status: "error"; message: string }>;
};

/** Cut-outs that can be dragged into place. A position runs from 0 to 1 across the canvas. */
export function LookCanvas({ pieces: initialPieces, onSave }: LookCanvasProps) {
  const [pieces, setPieces] = useState(initialPieces);
  const [dragId, setDragId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  function moveTo(garmentId: string, clientX: number, clientY: number) {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box) return;

    const x = clamp((clientX - box.left) / box.width, 0, 1);
    const y = clamp((clientY - box.top) / box.height, 0, 1);

    setPieces((current) =>
      current.map((piece) => (piece.garmentId === garmentId ? { ...piece, x, y } : piece))
    );
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const result = await onSave(
        pieces.map((piece) => ({
          garment_id: piece.garmentId,
          x: piece.x,
          y: piece.y,
          z: piece.z,
          scale: piece.scale,
          rotation: piece.rotation
        }))
      );
      if (result.status === "error") setError(result.message);
    } catch {
      setError("We couldn't save the arrangement. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div
        ref={boxRef}
        className="relative aspect-[.9] w-full overflow-hidden rounded-tile bg-paper"
        onPointerMove={(event) => {
          if (dragId) moveTo(dragId, event.clientX, event.clientY);
        }}
        onPointerUp={() => setDragId(null)}
        onPointerLeave={() => setDragId(null)}
      >
        {pieces.map((piece) => (
          <button
            key={piece.garmentId}
            type="button"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              setDragId(piece.garmentId);
            }}
            style={{
              position: "absolute",
              left: `${piece.x * 100}%`,
              top: `${piece.y * 100}%`,
              transform: `translate(-50%, -50%) rotate(${piece.rotation}deg) scale(${piece.scale})`,
              zIndex: piece.z,
              touchAction: "none",
              cursor: dragId === piece.garmentId ? "grabbing" : "grab"
            }}
            className="h-16 w-14 overflow-hidden rounded-tile border border-line bg-cream"
          >
            {piece.previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={piece.previewUrl} alt={piece.category} className="h-full w-full object-contain" />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-meta text-ink-meta">
                {piece.category}
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="flex flex-col items-start gap-s14 pt-s14">
        <PillButton type="button" fullWidth={false} onClick={handleSave} pending={saving} pendingLabel="saving">
          save arrangement
        </PillButton>
        {error ? <FieldError>{error}</FieldError> : null}
      </div>
    </div>
  );
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

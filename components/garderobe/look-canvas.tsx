"use client";

import { useRef, useState } from "react";
import { pieceWidth } from "@/lib/domain/outfits/placement";
import { FieldError } from "./field";
import { PillButton } from "./pill-button";
import { StoredImage } from "./stored-image";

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

/** How far one arrow key moves a piece, so that arranging a look does not need a pointer. */
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-0.02, 0],
  ArrowRight: [0.02, 0],
  ArrowUp: [0, -0.02],
  ArrowDown: [0, 0.02]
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
  const [moved, setMoved] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  function moveTo(garmentId: string, clientX: number, clientY: number) {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box) return;

    place(garmentId, () => ({ x: (clientX - box.left) / box.width, y: (clientY - box.top) / box.height }));
  }

  function place(garmentId: string, next: (piece: CanvasPiece) => { x: number; y: number }) {
    setMoved(true);
    setPieces((current) =>
      current.map((piece) => {
        if (piece.garmentId !== garmentId) return piece;
        const { x, y } = next(piece);
        return { ...piece, x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
      })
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
      else setMoved(false);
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
            onKeyDown={(event) => {
              const step = ARROWS[event.key];
              if (!step) return;
              event.preventDefault();
              place(piece.garmentId, ({ x, y }) => ({ x: x + step[0], y: y + step[1] }));
            }}
            style={{
              position: "absolute",
              width: `${pieceWidth(pieces.length) * 100}%`,
              left: `${piece.x * 100}%`,
              top: `${piece.y * 100}%`,
              transform: `translate(-50%, -50%) rotate(${piece.rotation}deg) scale(${piece.scale})`,
              zIndex: piece.z,
              touchAction: "none",
              cursor: dragId === piece.garmentId ? "grabbing" : "grab"
            }}
            className="aspect-[.8]"
          >
            {piece.previewUrl ? (
              <StoredImage
                src={piece.previewUrl}
                alt={piece.category}
                width={320}
                height={400}
                sizes="(min-width: 768px) 25vw, 44vw"
                draggable={false}
                loading="eager"
                className="h-full w-full object-contain"
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center rounded-tile border border-line bg-cream text-meta text-ink-meta">
                {piece.category}
              </span>
            )}
          </button>
        ))}
      </div>
      {moved || saving || error ? (
        <div className="flex flex-col items-start gap-s14 pt-s14">
          <PillButton type="button" size="compact" fullWidth={false} onClick={handleSave} pending={saving} pendingLabel="saving">
            save arrangement
          </PillButton>
          {error ? <FieldError>{error}</FieldError> : null}
        </div>
      ) : pieces.length ? (
        <p className="pt-s8 text-meta text-ink-meta">Drag a piece to move it.</p>
      ) : null}
    </div>
  );
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

import Image from "next/image";
import type { ReactNode } from "react";

export type CutoutTileProps = {
  src: string | null;
  alt: string;
  /** Shoes and bags sit in the centre rather than on the bottom edge. */
  centre?: boolean;
  /** Removes the tile and gives the garment a soft shadow, for the one featured piece on a page. */
  lifted?: boolean;
  /** Fades the garment when it is reserved, sold or unavailable. */
  dimmed?: boolean;
  /** Loads the image early. Use it only for the main image of a page. */
  priority?: boolean;
  className?: string;
  sizes?: string;
  /** A Tag, placed in the bottom left corner. */
  children?: ReactNode;
};

/** The cut-out tile: .78 aspect ratio, with the garment flush to the bottom. */
export function CutoutTile({
  src,
  alt,
  centre = false,
  lifted = false,
  dimmed = false,
  priority = false,
  className = "",
  sizes = "200px",
  children
}: CutoutTileProps) {
  return (
    <div
      className={[
        "relative aspect-[.78]",
        lifted ? "" : "overflow-hidden rounded-tile bg-paper",
        className
      ].join(" ")}
    >
      {src ? (
        <Image
          src={src}
          alt={alt}
          fill
          unoptimized
          priority={priority}
          className={[
            "object-contain",
            centre ? "" : "object-bottom",
            lifted ? "drop-shadow-lifted" : "",
            dimmed ? "opacity-45" : ""
          ].join(" ")}
          sizes={sizes}
        />
      ) : (
        <div
          role={alt ? "img" : undefined}
          aria-label={alt ? `${alt}, no photo yet` : undefined}
          className={`absolute inset-0 rounded-tile ${dimmed ? "opacity-45" : ""}`}
          style={{
            backgroundImage: "repeating-linear-gradient(135deg, #ebe4d8 0 6px, #e3dacb 6px 12px)"
          }}
        />
      )}
      {children ? <div className="absolute bottom-s8 left-s8 right-s8 flex flex-wrap gap-s4">{children}</div> : null}
    </div>
  );
}

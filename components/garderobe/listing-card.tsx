import Link from "next/link";
import type { Route } from "next";
import { CutoutTile } from "./cutout-tile";
import { formatAud, formatWearCount } from "./format";
import { Tag } from "./tag";

export type ListingCardProps = {
  href: string;
  title: string;
  askCents: number;
  photoUrl: string | null;
  /** Describes the photo. The title is used when it is left out. */
  photoAlt?: string;
  suburb: string;
  /** Distance between suburb centres, so it is always given as "about". */
  distanceKm?: number | null;
  size?: string | null;
  condition?: string | null;
  /** Null means that the seller has not shared it, and the card then says nothing. */
  wearCount?: number | null;
  status?: "live" | "reserved" | "sold";
  /** Shoes and bags. */
  centrePhoto?: boolean;
  priority?: boolean;
  as?: "h2" | "h3" | "h4";
};

/** One piece for sale nearby. The whole card is a single link named after the piece. */
export function ListingCard({
  href,
  title,
  askCents,
  photoUrl,
  photoAlt,
  suburb,
  distanceKm,
  size,
  condition,
  wearCount,
  status = "live",
  centrePhoto,
  priority,
  as: Heading = "h3"
}: ListingCardProps) {
  const unavailable = status !== "live";
  const distance =
    distanceKm === null || distanceKm === undefined
      ? null
      : distanceKm < 1
        ? "under 1 km"
        : `about ${Math.round(distanceKm)} km`;
  const facts = [suburb, distance].filter(Boolean).join(" · ");
  const details = [size ? `size ${size}` : null, condition].filter(Boolean).join(" · ");

  return (
    <article className="group/card relative min-w-0">
      <CutoutTile
        src={photoUrl}
        alt={photoAlt ?? title}
        centre={centrePhoto}
        dimmed={unavailable}
        priority={priority}
        sizes="(min-width: 1024px) 280px, (min-width: 768px) 33vw, 50vw"
      >
        {unavailable ? <Tag tone={status === "sold" ? "positive" : "highlight"}>{status}</Tag> : null}
      </CutoutTile>
      <div className="flex items-baseline justify-between gap-s8 pt-s8">
        <Heading className="min-w-0 text-item font-normal text-ink">
          <Link
            href={href as Route}
            className="text-ink outline-none after:absolute after:inset-0 after:rounded-tile group-hover/card:text-oxblood focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-oxblood"
          >
            {title}
          </Link>
        </Heading>
        <p className={`shrink-0 text-item ${status === "sold" ? "text-ink-meta" : "text-ink"}`}>{formatAud(askCents)}</p>
      </div>
      <p className="pt-s4 text-meta text-ink-meta">{facts}</p>
      {details ? <p className="text-meta text-ink-meta">{details}</p> : null}
      {wearCount !== null && wearCount !== undefined ? (
        <p className="text-meta text-oxblood">{formatWearCount(wearCount)}</p>
      ) : null}
    </article>
  );
}

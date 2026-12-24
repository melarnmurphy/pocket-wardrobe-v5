import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  MARKETING_SIGN_IN,
  MARKETING_START,
  MarketingBar
} from "@/components/marketing-chrome";
import styles from "@/app/marketing.module.css";

export const metadata: Metadata = {
  title: "Resale · Garderobe",
  description:
    "Sell clothes to someone in your part of Adelaide, meet in person and settle up directly. Garderobe never takes a cut."
};

/** These show what a listing looks like. Nobody is selling them, and the page says so. */
const EXAMPLES = [
  { file: "dress-red-floral.png", name: "red floral midi", price: "A$120", meta: "example · worn 4 times" },
  { file: "piece-sheer-blouse.png", name: "sheer blouse", price: "A$45", meta: "example · worn twice" },
  { file: "slip-dress-black.png", name: "black slip dress", price: "A$80", meta: "example · worn 11 times" },
  { file: "piece-black-heels.png", name: "black heels", price: "A$60", meta: "example · worn 8 times" },
  { file: "shirt-dress-black.png", name: "shirt dress", price: "A$95", meta: "example · worn once" },
  { file: "piece-bias-skirt.png", name: "bias slip skirt", price: "A$55", meta: "example · worn 19 times" },
  { file: "blouse-sheer-black.png", name: "black blouse", price: "A$40", meta: "example · worn 6 times" },
  { file: "gown-black-front.png", name: "black gown", price: "A$240", meta: "example · worn twice" }
] as const;

export default function NearbyMarketingPage() {
  return (
    <main className={styles.page}>
      <MarketingBar active="resale" />
      <div className={styles.nearbyHead}>
        <div>
          <h1 className={styles.heroTitle}>not reaching for it? someone else might.</h1>
          <p className={styles.meta}>
            Sell to someone close by, across Adelaide. The pieces below are examples and are not for sale.
          </p>
        </div>
      </div>

      <div className={styles.listingGrid}>
        {EXAMPLES.map((item) => (
          <article key={item.name}>
            <div className={styles.tilePhoto}>
              <Image
                src={`/cutouts/${item.file}`}
                alt=""
                fill
                sizes="(max-width: 1100px) 50vw, 25vw"
                style={{ objectFit: "contain", padding: 14 }}
              />
            </div>
            <div className={styles.tileRow}>
              <span>{item.name}</span>
              <span>{item.price}</span>
            </div>
            <p className={styles.tileMeta}>{item.meta}</p>
          </article>
        ))}
      </div>

      <div className={styles.darkBar}>
        <p>
          Set a fair price with help from what similar pieces go for. Meet in a public place and settle up
          directly, in cash if you like. Garderobe never handles the money or takes a cut.
        </p>
        <nav>
          <Link href={MARKETING_SIGN_IN} className={styles.ctaGhost}>
            sign in
          </Link>
          <Link href={MARKETING_START} className={styles.ctaBlush}>
            start for free
          </Link>
        </nav>
      </div>
      <p className={styles.fine} style={{ padding: "16px 24px" }}>
        Suburb data from the{" "}
        <a href="https://data.sa.gov.au/data/dataset/suburb-boundaries" style={{ textDecoration: "underline" }}>
          Government of South Australia
        </a>
        , changed and used under{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/" style={{ textDecoration: "underline" }}>
          CC BY 4.0
        </a>
        .
      </p>
    </main>
  );
}

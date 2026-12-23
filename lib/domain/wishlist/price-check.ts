import { parseProductPrice } from "@/lib/domain/ingestion/adapters";
import { fetchSafeRemoteUrl, readResponseBytesWithLimit } from "@/lib/security/safe-remote-url";

const FETCH_TIMEOUT_MS = 6000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

export interface FetchedPrice {
  priceCents: number;
  currency: string;
}

/** A shop often shows a price of 0 for a piece it no longer sells, so 0 is not a price. */
function toPriceCents(raw: unknown): number | null {
  const price = typeof raw === "number" ? raw : parseProductPrice(String(raw));
  return price !== null && price > 0 ? Math.round(price * 100) : null;
}

function findOfferPrice(node: unknown, depth = 0): FetchedPrice | null {
  if (!node || typeof node !== "object" || depth > 4) return null;
  const obj = node as Record<string, unknown>;

  const offers = obj.offers;
  if (offers) {
    const offerList = Array.isArray(offers) ? offers : [offers];
    for (const offer of offerList) {
      if (offer && typeof offer === "object") {
        const offerObj = offer as Record<string, unknown>;
        const price = offerObj.price ?? offerObj.lowPrice;
        if (price !== undefined) {
          const cents = toPriceCents(price);
          if (cents !== null) {
            const currency = typeof offerObj.priceCurrency === "string" ? offerObj.priceCurrency : "AUD";
            return { priceCents: cents, currency };
          }
        }
      }
    }
  }

  for (const value of Object.values(obj)) {
    if (value && typeof value === "object") {
      const found = findOfferPrice(value, depth + 1);
      if (found) return found;
    }
  }

  return null;
}

function extractPriceFromHtml(html: string): FetchedPrice | null {
  const ldJsonBlocks = [
    ...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)
  ];
  for (const match of ldJsonBlocks) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const candidates = Array.isArray(parsed) ? parsed : [parsed];
      for (const candidate of candidates) {
        const found = findOfferPrice(candidate);
        if (found) return found;
      }
    } catch {
      continue;
    }
  }

  const amountMatch = html.match(
    /<meta[^>]+property=["']product:price:amount["'][^>]+content=["']([\d.,]+)["']/i
  );
  const currencyMatch = html.match(
    /<meta[^>]+property=["']product:price:currency["'][^>]+content=["']([A-Z]{3})["']/i
  );
  if (amountMatch) {
    const cents = toPriceCents(amountMatch[1]);
    if (cents !== null) {
      return { priceCents: cents, currency: currencyMatch?.[1] ?? "AUD" };
    }
  }

  return null;
}

/**
 * Best-effort only: reads whichever of schema.org JSON-LD (Product/Offer)
 * or Open Graph product:price meta tags a page happens to expose. There is
 * no per-retailer integration — a page with neither returns null, which the
 * caller treats as "couldn't check this one," not an error.
 */
export async function fetchPriceFromUrl(sourceUrl: string): Promise<FetchedPrice | null> {
  try {
    const response = await fetchSafeRemoteUrl(sourceUrl, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { "user-agent": "Mozilla/5.0 (compatible; GarderobeWishlistBot/1.0)" }
    });
    if (!response.ok) return null;
    // The price is usually near the top, so the first part of a very long page is still worth reading.
    const { bytes } = await readResponseBytesWithLimit(response, MAX_RESPONSE_BYTES);
    return extractPriceFromHtml(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

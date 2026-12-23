import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchPriceFromUrl } from "@/lib/domain/wishlist/price-check";

const { lookup } = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock("node:dns", () => ({ promises: { lookup } }));

const fetchMock = vi.fn();
const offer = (price: unknown) =>
  `<script type="application/ld+json">${JSON.stringify({ offers: { price, priceCurrency: "EUR" } })}</script>`;

describe("fetchPriceFromUrl", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    lookup.mockResolvedValue([{ address: "93.184.216.34" }]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it.each([
    ["1.299,00", 129900],
    ["$1,299.95", 129995],
    [49.95, 4995]
  ])("reads an offer price of %s", async (price, priceCents) => {
    fetchMock.mockResolvedValue(new Response(offer(price)));
    expect(await fetchPriceFromUrl("https://shop.example/a")).toEqual({ priceCents, currency: "EUR" });
  });

  it.each(["", "0", 0, "sold out"])("does not report %o as a price", async (price) => {
    fetchMock.mockResolvedValue(new Response(offer(price)));
    expect(await fetchPriceFromUrl("https://shop.example/a")).toBeNull();
  });

  it("falls back to the product price tags", async () => {
    fetchMock.mockResolvedValue(new Response('<meta property="product:price:amount" content="80.00">'));
    expect(await fetchPriceFromUrl("https://shop.example/a")).toEqual({ priceCents: 8000, currency: "AUD" });
  });

  it("refuses a redirect to a private address", async () => {
    lookup.mockImplementation(async (host: string) => [
      { address: host === "shop.example" ? "93.184.216.34" : "::ffff:10.0.0.1" }
    ]);
    fetchMock.mockResolvedValueOnce(
      new Response(null, { status: 301, headers: { location: "http://internal.example/" } })
    );

    expect(await fetchPriceFromUrl("https://shop.example/a")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("stops reading a page after two megabytes, and uses the part it has", async () => {
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        const chunk = new Uint8Array(512 * 1024);
        if (sent === 0) chunk.set(new TextEncoder().encode(offer(10)));
        sent += chunk.byteLength;
        controller.enqueue(chunk);
      }
    });
    fetchMock.mockResolvedValue(new Response(body));

    expect(await fetchPriceFromUrl("https://shop.example/a")).toEqual({ priceCents: 1000, currency: "EUR" });
    expect(sent).toBeLessThan(4 * 1024 * 1024);
  });

  it("returns null for an invalid address or a failed request", async () => {
    fetchMock.mockRejectedValue(new Error("network"));
    expect(await fetchPriceFromUrl("not a link")).toBeNull();
    expect(await fetchPriceFromUrl("https://shop.example/a")).toBeNull();
  });
});

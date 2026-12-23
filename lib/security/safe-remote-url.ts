import { promises as dns } from "node:dns";
import net from "node:net";

/** An IPv4 rule also matches the same address written as IPv4-mapped IPv6. */
const PRIVATE_ADDRESSES = new net.BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3]
] as const) {
  PRIVATE_ADDRESSES.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [
  ["::", 127],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8]
] as const) {
  PRIVATE_ADDRESSES.addSubnet(network, prefix, "ipv6");
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

function isPrivateAddress(address: string) {
  const version = net.isIP(address);
  return version === 0 || PRIVATE_ADDRESSES.check(address, version === 4 ? "ipv4" : "ipv6");
}

export async function assertSafeRemoteUrl(rawUrl: string): Promise<URL> {
  const url = new URL(rawUrl);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("That link uses an unsupported address type.");
  }
  if (url.hostname === "localhost" || url.hostname.endsWith(".localhost")) {
    throw new Error("That link points to a private address.");
  }
  const addresses = await dns.lookup(url.hostname, { all: true });
  if (!addresses.length || addresses.some(({ address }) => isPrivateAddress(address))) {
    throw new Error("That link points to a private address.");
  }
  return url;
}

/** Follows redirects one at a time, so that every address is checked before it is contacted. */
export async function fetchSafeRemoteUrl(
  rawUrl: string,
  init: Omit<RequestInit, "redirect"> = {},
  maxRedirects = 5
): Promise<Response> {
  let url = await assertSafeRemoteUrl(rawUrl);
  for (let redirects = 0; redirects <= maxRedirects; redirects++) {
    const response = await fetch(url, { ...init, redirect: "manual" });
    const location = response.headers.get("location");
    if (!REDIRECT_STATUSES.has(response.status) || !location) return response;
    await response.body?.cancel();
    url = await assertSafeRemoteUrl(new URL(location, url).toString());
  }
  throw new Error("That link redirects too many times.");
}

/** Reads the body up to the limit, and says whether anything was left unread. */
export async function readResponseBytesWithLimit(response: Response, maxBytes: number) {
  const reader = response.body?.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    if (total + value.byteLength > maxBytes) {
      truncated = true;
      await reader.cancel();
      break;
    }
    total += value.byteLength;
    chunks.push(value);
  }
  return { bytes: Buffer.concat(chunks), truncated };
}

export async function readResponseTextWithLimit(response: Response, maxBytes: number) {
  const { bytes, truncated } = await readResponseBytesWithLimit(response, maxBytes);
  if (truncated) throw new Error("That product page is too large to read.");
  return new TextDecoder().decode(bytes);
}

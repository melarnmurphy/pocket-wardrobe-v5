import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StorageClient } from "@/lib/domain/wardrobe/signed-urls";
import { createFakeSupabase } from "./helpers/fake-supabase";

const shared = new Map<string, unknown>();
let redisFails = false;
vi.mock("@upstash/redis", () => ({
  Redis: class {
    async mget(...keys: string[]) {
      if (redisFails) throw new Error("Redis is down.");
      return keys.map((key) => shared.get(key) ?? null);
    }
    pipeline() {
      const writes: Array<() => void> = [];
      return {
        set: (key: string, value: unknown) => writes.push(() => shared.set(key, value)),
        exec: async () => writes.forEach((write) => write())
      };
    }
  }
}));

const PATH = "user-1/garment/coat.jpg";
let fake: ReturnType<typeof createFakeSupabase>;
const client = () => fake.client as unknown as StorageClient;

/** Loads a fresh copy of the module, as a new function instance would. */
async function newInstance() {
  vi.resetModules();
  return import("@/lib/domain/wardrobe/signed-urls");
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-23T00:00:00Z"), toFake: ["Date"] });
  fake = createFakeSupabase({ tables: {} });
  shared.clear();
  redisFails = false;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("signStoragePaths", () => {
  it("reuses a URL for an hour, then signs a new one", async () => {
    const { signStoragePaths } = await newInstance();
    const sign = async () => (await signStoragePaths(client(), "user-1", "garment-originals", [PATH])).get(PATH);

    const first = await sign();
    vi.setSystemTime(new Date("2026-12-23T00:59:59Z"));
    expect(await sign()).toBe(first);
    vi.setSystemTime(new Date("2026-12-23T01:00:00Z"));
    expect(await sign()).not.toBe(first);
    expect(fake.signed).toHaveLength(2);
  });

  it("signs only the paths that are not cached yet", async () => {
    const { signStoragePaths } = await newInstance();
    await signStoragePaths(client(), "user-1", "garment-originals", [PATH]);
    await signStoragePaths(client(), "user-1", "garment-originals", [PATH, "user-1/new.jpg"]);

    expect(fake.signed.map(({ paths }) => paths)).toEqual([[PATH], ["user-1/new.jpg"]]);
  });

  it("never gives one user a URL made for another", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.test");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token");
    const { signStoragePaths } = await newInstance();
    const owner = await signStoragePaths(client(), "user-1", "garment-originals", [PATH]);
    const other = await signStoragePaths(client(), "user-2", "garment-originals", [PATH]);
    const again = await signStoragePaths(client(), "user-2", "garment-originals", [PATH]);

    expect(new Set([owner.get(PATH), other.get(PATH), again.get(PATH)]).size).toBe(3);
    expect([...shared.keys()].every((key) => key.includes(":user-1:"))).toBe(true);
  });

  it("shares URLs between function instances through Redis", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.test");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token");
    const first = await (await newInstance()).signStoragePaths(client(), "user-1", "garment-originals", [PATH]);
    const second = await (await newInstance()).signStoragePaths(client(), "user-1", "garment-originals", [PATH]);

    expect(second.get(PATH)).toBe(first.get(PATH));
    expect(fake.signed).toHaveLength(1);
  });

  it("still signs when Redis is down", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.test");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token");
    vi.spyOn(console, "error").mockImplementation(() => {});
    redisFails = true;
    const { signStoragePaths } = await newInstance();

    const urls = await signStoragePaths(client(), "user-1", "garment-originals", [PATH]);
    expect(urls.get(PATH)).toContain(PATH);
  });
});

describe("garmentImageBucket", () => {
  it.each([
    ["user-1/draft-crops/source/draft.jpg", "garment-cutouts"],
    ["user-1/pipeline-cutouts/1-coat.png", "garment-cutouts"],
    ["user-1/pipeline-uploads/1-coat.jpg", "garment-originals"],
    ["user-1/garment/1-feature-coat.jpg", "garment-originals"]
  ])("%s is in %s", async (path, bucket) => {
    const { garmentImageBucket } = await newInstance();
    expect(garmentImageBucket(path)).toBe(bucket);
  });
});

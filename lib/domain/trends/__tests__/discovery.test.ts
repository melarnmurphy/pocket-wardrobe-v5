import { beforeEach, describe, expect, it, vi } from "vitest";
import { runTrendDiscoveryScan } from "@/lib/domain/trends/discovery";
import type { GroundingScanner } from "@/lib/domain/trends/prompts/grounding-prompts";

const { from, extractArticleContent } = vi.hoisted(() => ({ from: vi.fn(), extractArticleContent: vi.fn() }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({ from }) }));
vi.mock("@/lib/domain/trends/extractors/article-content", () => ({ extractArticleContent }));

type Failure = { code?: string; message: string } | null;
type JobRow = { job_type: string; metadata_json: Record<string, unknown> };

let storedUrls: string[];
let sourceError: Failure;
let queueError: Failure;
let sources: Array<Record<string, unknown>>;
let queued: JobRow[];
let deleted: string[];
let finished: Array<{ status: string }>;

const scanner = {
  archetype: "editorial",
  targetTrendTypes: ["colour"],
  recencyWindowDays: 7,
  authorityByDomain: { "vogue.com": 0.85 },
  buildGroundingQuery: () => "spring trends"
} as unknown as GroundingScanner;

function citation(url: string) {
  return { url, title: "Search title", snippet: "Search snippet" };
}

function scan(citations: Array<ReturnType<typeof citation>>) {
  return runTrendDiscoveryScan(scanner, { now: "2026-12-01T00:00:00Z" }, {
    adapter: {
      sourceName: "test-search",
      sourceType: "search",
      search: async () => ({ citations, groundingAvailable: true }) as never
    }
  });
}

describe("runTrendDiscoveryScan", () => {
  beforeEach(() => {
    storedUrls = [];
    sourceError = queueError = null;
    sources = [];
    queued = [];
    deleted = [];
    finished = [];
    extractArticleContent.mockReset().mockResolvedValue(null);

    from.mockImplementation((table: string) =>
      table === "trend_sources"
        ? {
            select: () => ({
              eq: (_column: string, url: string) => ({
                maybeSingle: async () => ({ data: storedUrls.includes(url) ? { id: "old" } : null })
              })
            }),
            insert: (row: Record<string, unknown>) => {
              if (!sourceError) sources.push(row);
              const data = sourceError ? null : { id: `source-${sources.length}` };
              return { select: () => ({ single: async () => ({ data, error: sourceError }) }) };
            },
            delete: () => ({ eq: async (_column: string, id: string) => void deleted.push(id) })
          }
        : {
            insert: (row: JobRow) => {
              if (row.job_type === "source_ingestion") {
                return { select: () => ({ single: async () => ({ data: { id: "scan-1" }, error: null }) }) };
              }
              if (!queueError) queued.push(row);
              return Promise.resolve({ error: queueError });
            },
            update: (row: { status: string }) => {
              finished.push(row);
              return { eq: async () => ({ error: null }) };
            }
          }
    );
  });

  it("stores each new source and queues it to be read", async () => {
    storedUrls = ["https://vogue.com/old"];
    extractArticleContent.mockResolvedValue({ text: "Article text", title: "Article title", extractor: "readability" });

    const result = await scan([citation("https://vogue.com/old"), citation("https://www.vogue.com/new")]);

    expect(result).toMatchObject({ citationCount: 2, newSourceCount: 1, queuedJobCount: 1 });
    expect(sources[0]).toMatchObject({ source_name: "vogue.com", title: "Article title", raw_text_excerpt: "Article text" });
    expect(queued[0].metadata_json).toMatchObject({ source_id: "source-1", content_extractor: "readability" });
    expect(finished.map((row) => row.status)).toEqual(["succeeded"]);
  });

  it("falls back to the search result when the article cannot be read", async () => {
    await scan([citation("https://vogue.com/a")]);

    expect(sources[0]).toMatchObject({ title: "Search title", raw_text_excerpt: "Search snippet" });
    expect(queued[0].metadata_json.content_extractor).toBe("search_snippet");
  });

  it("gives a publisher's authority to its own subdomains only", async () => {
    await scan([
      citation("https://vogue.com/a"),
      citation("https://shop.vogue.com/a"),
      citation("https://notvogue.com/a")
    ]);

    expect(queued.map((job) => job.metadata_json.authority_score)).toEqual([0.85, 0.85, 0.6]);
  });

  it("skips a source that another scan has just stored", async () => {
    sourceError = { code: "23505", message: "duplicate" };
    expect(await scan([citation("https://vogue.com/a")])).toMatchObject({ newSourceCount: 0, queuedJobCount: 0 });
  });

  it("removes a source it could not queue, so that the next scan tries it again", async () => {
    queueError = { message: "queue is down" };

    await expect(scan([citation("https://vogue.com/a")])).rejects.toThrow(/queue is down/);
    expect(deleted).toEqual(["source-1"]);
    expect(finished.map((row) => row.status)).toEqual(["failed"]);
  });
});

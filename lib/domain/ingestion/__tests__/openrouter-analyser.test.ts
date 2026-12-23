import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  analyzePhotoWithOpenRouter,
  DEFAULT_OPENROUTER_INGESTION_FALLBACK_MODEL,
  DEFAULT_OPENROUTER_INGESTION_MODEL
} from "@/lib/domain/ingestion/openrouter-analyser";

const { create, options } = vi.hoisted(() => ({ create: vi.fn(), options: vi.fn() }));
vi.mock("openai", () => ({
  default: class {
    chat = { completions: { create } };
    constructor(settings: unknown) {
      options(settings);
    }
  }
}));

const garment = {
  title: "navy shirt",
  category: "shirt",
  colour: "navy",
  material: "",
  style: "",
  confidence: 0.8,
  role: "top",
  notes: ""
};
const params = { apiKey: "test-key", imageUrl: "https://photos.example/1.jpg" };

function givenAnswer(content: string | null) {
  create.mockResolvedValue({ choices: [{ message: { content } }] });
}

describe("analyzePhotoWithOpenRouter", () => {
  beforeEach(() => vi.resetAllMocks());

  it("sends the photo privately and returns the garments", async () => {
    givenAnswer(JSON.stringify({ garments: [garment] }));

    expect(await analyzePhotoWithOpenRouter(params)).toEqual({ garments: [garment] });
    const request = create.mock.calls[0][0];
    expect(request.models).toEqual([
      DEFAULT_OPENROUTER_INGESTION_MODEL,
      DEFAULT_OPENROUTER_INGESTION_FALLBACK_MODEL
    ]);
    expect(request.provider).toEqual({ zdr: true, data_collection: "deny" });
    expect(request.messages[1].content[1].image_url.url).toBe(params.imageUrl);
  });

  it("finishes every attempt inside the worker's 60 seconds", async () => {
    givenAnswer('{"garments":[]}');
    await analyzePhotoWithOpenRouter(params);

    const { timeout, maxRetries } = options.mock.calls[0][0];
    expect(timeout * (maxRetries + 1)).toBeLessThan(60_000);
  });

  it("uses the models it is given", async () => {
    givenAnswer('{"garments":[]}');
    await analyzePhotoWithOpenRouter({ ...params, model: "a", fallbackModel: "b" });
    expect(create.mock.calls[0][0]).toMatchObject({ model: "a", models: ["a", "b"] });
  });

  it("shortens long text instead of losing the garments", async () => {
    givenAnswer(JSON.stringify({ garments: [{ ...garment, notes: "n".repeat(400) }, garment] }));

    const { garments } = await analyzePhotoWithOpenRouter(params);
    expect(garments).toHaveLength(2);
    expect(garments[0].notes).toHaveLength(240);
  });

  it.each([
    [null, /no garment analysis/],
    ["not json", /invalid garment analysis/]
  ])("rejects an answer of %o", async (content, message) => {
    givenAnswer(content);
    await expect(analyzePhotoWithOpenRouter(params)).rejects.toThrow(message);
  });

  it.each([{ confidence: 1.4 }, { category: " " }])("rejects a garment with %o", async (wrong) => {
    givenAnswer(JSON.stringify({ garments: [{ ...garment, ...wrong }] }));
    await expect(analyzePhotoWithOpenRouter(params)).rejects.toThrow();
  });
});

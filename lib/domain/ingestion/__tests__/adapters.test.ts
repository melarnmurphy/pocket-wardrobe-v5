import { describe, expect, it } from "vitest";
import {
  directUploadAdapter,
  outfitDecompositionAdapter,
  parseProductPrice,
  productUrlAdapter,
  receiptAdapter
} from "@/lib/domain/ingestion/adapters";
import type { ProductMetadata } from "@/lib/domain/ingestion/extractors";

const baseProductMetadata: ProductMetadata = {
  title: "Ivory Trench Coat",
  brand: "Test Brand",
  category: "coat",
  colour: "ivory",
  fit: "relaxed",
  material: "cotton",
  retailer: "example.com",
  description: "Lightweight trench coat",
  price: "AUD 249.00",
  currency: "AUD",
  image_url: "https://cdn.example.com/trench.jpg",
  attributes: [],
  styling_suggestions: []
};

describe("parseProductPrice", () => {
  it("normalizes displayed product prices", () => {
    expect(parseProductPrice("AUD 249.00")).toBe(249);
    expect(parseProductPrice("$1,299.95")).toBe(1299.95);
    expect(parseProductPrice(null)).toBeNull();
  });

  it.each([
    ["1.299,00 €", 1299],
    ["49,95", 49.95],
    ["$49.95 - $89.95", 49.95],
    ["249.000000", 249],
    ["Rs. 1,299", 1299],
    ["0.50", 0.5]
  ])("reads %s as %d", (text, price) => {
    expect(parseProductPrice(text)).toBe(price);
  });

  it("treats text without a number as unknown rather than free", () => {
    expect(parseProductPrice("sold out")).toBeNull();
    expect(parseProductPrice("")).toBeNull();
  });
});

describe("productUrlAdapter", () => {
  it("builds a review draft payload instead of a final garment payload", () => {
    const draft = productUrlAdapter.buildDraft({
      productUrl: "https://example.com/products/ivory-trench",
      titleHint: "ivory trench",
      extracted: baseProductMetadata
    });

    expect(draft.sourceType).toBe("product_url");
    expect(draft.title).toBe("Ivory Trench Coat");
    expect(draft.category).toBe("coat");
    expect(draft.purchasePrice).toBe(249);
    expect(draft.extractionSource).toBe("retailer metadata");
    expect(draft.metadata.extracted_image_url).toBe("https://cdn.example.com/trench.jpg");
  });

  it("sets ai_text provenance on fields extracted from retailer metadata", () => {
    const draft = productUrlAdapter.buildDraft({
      productUrl: "https://example.com/products/ivory-trench",
      titleHint: "ivory trench",
      extracted: baseProductMetadata
    });

    expect(draft.fieldConfidence?.title).toBe(0.8);
    expect(draft.fieldProvenance?.title).toBe("ai_text");
    expect(draft.fieldConfidence?.category).toBe(0.75);
    expect(draft.fieldProvenance?.category).toBe("ai_text");
    expect(draft.fieldConfidence?.colour).toBe(0.7);
    expect(draft.fieldConfidence?.brand).toBe(0.8);
    expect(draft.fieldConfidence?.retailer).toBe(0.85);
    expect(draft.fieldConfidence?.purchase_price).toBe(0.85);
    expect(draft.fieldConfidence?.purchase_currency).toBe(0.85);
  });

  it("sets url_parse provenance for title when only titleHint available", () => {
    const draft = productUrlAdapter.buildDraft({
      productUrl: "https://example.com/products/mystery-item",
      titleHint: "mystery item",
      extracted: {
        title: null,
        brand: null,
        category: null,
        colour: null,
        fit: null,
        material: null,
        retailer: null,
        description: null,
        price: null,
        currency: null,
        image_url: null,
        attributes: [],
        styling_suggestions: []
      }
    });

    expect(draft.fieldConfidence?.title).toBe(0.45);
    expect(draft.fieldProvenance?.title).toBe("url_parse");
    expect(draft.fieldConfidence?.category).toBe(0.2);
    expect(draft.fieldProvenance?.category).toBe("rule_based");
  });
});

describe("directUploadAdapter", () => {
  it("builds a low-confidence manual review draft when no detector result exists", () => {
    const draft = directUploadAdapter.buildDraft({
      fileName: "black-linen-dress.jpg"
    });

    expect(draft.sourceType).toBe("direct_upload");
    expect(draft.title).toBe("black linen dress");
    expect(draft.confidence).toBe(0.05);
    expect(draft.extractionSource).toBe("manual entry");
    expect(draft.fieldConfidence).toBeUndefined();
    expect(draft.fieldProvenance).toBeUndefined();
  });

  it("builds a detector-backed review draft with bbox provenance", () => {
    const draft = directUploadAdapter.buildDraft({
      fileName: "outfit.jpg",
      detected: {
        category: "blazer",
        confidence: 0.88,
        bbox: [10, 20, 100, 180],
        colour: "navy",
        material: "wool",
        style: "tailored",
        tag: "navy wool blazer",
        embedding: Array(768).fill(0.1)
      }
    });

    expect(draft.sourceType).toBe("direct_upload");
    expect(draft.category).toBe("blazer");
    expect(draft.bbox).toEqual([10, 20, 100, 180]);
    expect(draft.extractionSource).toBe("image analysis");
    expect(draft.fieldConfidence?.category).toBe(0.88);
    expect(draft.fieldConfidence?.colour).toBe(0.88);
    expect(draft.fieldConfidence?.material).toBe(0.88);
    expect(draft.fieldConfidence?.style).toBe(0.88);
    expect(draft.fieldConfidence?.title).toBe(0.88);
    expect(draft.fieldProvenance?.category).toBe("ai_vision");
    expect(draft.fieldProvenance?.colour).toBe("ai_vision");
    expect(draft.fieldConfidence?.brand).toBeUndefined();
    expect(draft.fieldConfidence?.retailer).toBeUndefined();
    expect(draft.metadata.detector_model).toBe("self-hosted-fashion-v1");
  });
});

describe("receiptAdapter", () => {
  it("builds a review draft from a parsed receipt candidate", () => {
    const draft = receiptAdapter.buildDraft({
      fileName: "receipt.pdf",
      extractionSource: "pasted text",
      candidate: {
        title: "Wool Blazer",
        category: "blazer",
        colour: null,
        brand: "Basque",
        retailer: "Myer",
        price: 179.95,
        currency: "AUD",
        notes: null,
        confidence: 0.74
      }
    });

    expect(draft.sourceType).toBe("receipt");
    expect(draft.title).toBe("Wool Blazer");
    expect(draft.purchasePrice).toBe(179.95);
    expect(draft.metadata.receipt_retailer).toBe("Myer");
  });

  it("sets ai_text provenance on populated receipt fields using candidate confidence", () => {
    const draft = receiptAdapter.buildDraft({
      fileName: "receipt.pdf",
      extractionSource: "pasted text",
      candidate: {
        title: "Wool Blazer",
        category: "blazer",
        colour: null,
        brand: "Basque",
        retailer: "Myer",
        price: 179.95,
        currency: "AUD",
        notes: null,
        confidence: 0.74
      }
    });

    expect(draft.fieldConfidence?.title).toBe(0.74);
    expect(draft.fieldProvenance?.title).toBe("ai_text");
    expect(draft.fieldConfidence?.category).toBe(0.74);
    expect(draft.fieldProvenance?.category).toBe("ai_text");
    expect(draft.fieldConfidence?.colour).toBeUndefined();
    expect(draft.fieldConfidence?.brand).toBe(0.74);
    expect(draft.fieldConfidence?.retailer).toBe(0.74);
    expect(draft.fieldConfidence?.purchase_price).toBe(0.74);
    expect(draft.fieldConfidence?.purchase_currency).toBe(0.74);
  });
});

describe("outfitDecompositionAdapter", () => {
  it("maps detector vocabulary to canonical outfit roles", () => {
    const roleOf = (category: string, tag: string) =>
      outfitDecompositionAdapter.buildDraft({
        fileName: "full-look.jpg",
        detected: { category, tag, confidence: 0.9, bbox: [0, 0, 1, 1], colour: "", material: "", style: "", embedding: [] }
      }).role;

    expect(roleOf("jacket", "bourbon wool jacket")).toBe("outerwear");
    expect(roleOf("skirt", "bourbon mini skirt")).toBe("bottom");
    expect(roleOf("boots", "black knee-high boots")).toBe("shoes");
    expect(roleOf("handbag", "black leather bag")).toBe("bag");
    expect(roleOf("earrings", "gold hoops")).toBe("jewellery");
    expect(roleOf("top, t-shirt, sweatshirt", "string vest with ring detail")).toBe("top");
  });

  it("scaffolds an outfit-derived review draft without creating a garment", () => {
    const draft = outfitDecompositionAdapter.buildDraft({
      fileName: "full-look.jpg",
      role: "outerwear"
    });

    expect(draft.sourceType).toBe("outfit_decomposition");
    expect(draft.category).toBe("");
    expect(draft.style).toBe("outerwear");
    expect(draft.extractionSource).toBe("outfit decomposition scaffold");
    expect(draft.fieldConfidence).toBeUndefined();
    expect(draft.fieldProvenance).toBeUndefined();
  });

  it("builds a detector-backed outfit draft with field confidence when detected is provided", () => {
    const draft = outfitDecompositionAdapter.buildDraft({
      fileName: "outfit.jpg",
      detected: {
        category: "coat",
        confidence: 0.82,
        bbox: [5, 10, 90, 200],
        colour: "camel",
        material: "wool",
        style: "classic",
        tag: "camel wool coat",
        embedding: Array(768).fill(0.2)
      }
    });

    expect(draft.sourceType).toBe("outfit_decomposition");
    expect(draft.category).toBe("coat");
    expect(draft.colour).toBe("camel");
    expect(draft.material).toBe("wool");
    expect(draft.confidence).toBe(0.82);
    expect(draft.extractionSource).toBe("image analysis");
    expect(draft.bbox).toEqual([5, 10, 90, 200]);
    expect(draft.fieldConfidence?.category).toBe(0.82);
    expect(draft.fieldConfidence?.colour).toBe(0.82);
    expect(draft.fieldConfidence?.material).toBe(0.82);
    expect(draft.fieldConfidence?.style).toBe(0.82);
    expect(draft.fieldConfidence?.title).toBe(0.82);
    expect(draft.fieldProvenance?.category).toBe("ai_vision");
    expect(draft.fieldProvenance?.colour).toBe("ai_vision");
    expect(draft.fieldConfidence?.brand).toBeUndefined();
    expect(draft.metadata.detector_model).toBe("self-hosted-fashion-v1");
    expect(draft.role).toBe("outerwear");
    expect(draft.metadata.outfit_role).toBe("outerwear");
  });
});

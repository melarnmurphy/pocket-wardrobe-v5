import { readResponseBytesWithLimit } from "@/lib/security/safe-remote-url";
import { pipelineAnalyzeResponseSchema, type PipelineAnalyzeResponse } from "./index";
import { MAX_UPLOAD_BYTES } from "./limits.shared";

const IMAGE_DOWNLOAD_TIMEOUT_MS = 10_000;
/** The service may run for 60 seconds, and it often has to start up first. */
const SERVICE_TIMEOUT_MS = 90_000;
/** The scraper gives a page 30 seconds to load. */
const SCRAPER_TIMEOUT_MS = 45_000;

async function withTimeout<T>(
  what: string,
  timeoutMs: number,
  run: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    return await run(signal);
  } catch (error) {
    if (signal.aborted) throw new Error(`${what} timed out.`, { cause: error });
    throw error;
  }
}

export interface CallPipelineServiceParams {
  serviceUrl: string;
  imageUrl: string;
  threshold?: number;
  timeoutMs?: number;
}

export async function callPipelineService(
  params: CallPipelineServiceParams
): Promise<PipelineAnalyzeResponse> {
  const { serviceUrl, imageUrl, threshold = 0.5, timeoutMs = SERVICE_TIMEOUT_MS } = params;

  // Download the image from the signed Supabase URL
  const imageBlob = await withTimeout("The photo download", IMAGE_DOWNLOAD_TIMEOUT_MS, async (signal) => {
    const response = await fetch(imageUrl, { signal });
    if (!response.ok) {
      throw new Error(`Failed to fetch image: ${response.status}`);
    }
    const { bytes, truncated } = await readResponseBytesWithLimit(response, MAX_UPLOAD_BYTES);
    if (truncated) throw new Error("That photo is too large to analyse.");
    return new Blob([bytes], { type: response.headers.get("content-type") ?? "" });
  });

  // Re-upload as multipart to the fashion pipeline /analyse endpoint.
  const formData = new FormData();
  formData.append("file", imageBlob, "image.jpg");

  const url = new URL("/analyse", serviceUrl);
  url.searchParams.set("threshold", String(threshold));

  const raw = await withTimeout("The photo service", timeoutMs, async (signal) => {
    const response = await fetch(url, { method: "POST", body: formData, signal });
    if (!response.ok) throw await serviceError("Pipeline service", response);
    return await response.json() as Record<string, unknown>;
  });

  // The pipeline returns { filename, garment_count, garments: [...] }.
  // Extract garments and validate against our schema
  return pipelineAnalyzeResponseSchema.parse({ garments: raw["garments"] ?? [] });
}

export interface CallReceiptOcrServiceParams {
  serviceUrl: string;
  file: File;
}

export async function callReceiptOcrService(
  params: CallReceiptOcrServiceParams
): Promise<string> {
  const formData = new FormData();
  formData.append("file", params.file, params.file.name || "receipt");

  const rawText = await withTimeout("The receipt reader", SERVICE_TIMEOUT_MS, async (signal) => {
    const response = await fetch(new URL("/receipt-ocr", params.serviceUrl), {
      method: "POST",
      body: formData,
      signal
    });
    if (!response.ok) throw await serviceError("Receipt OCR service", response);
    return response.text();
  });
  const parsed = tryParseJson(rawText);

  if (parsed && typeof parsed === "object") {
    const candidate = [parsed.text, parsed.receipt_text, parsed.raw_text, parsed.markdown].find(
      (value): value is string => typeof value === "string" && value.trim().length > 0
    );

    if (candidate) {
      return candidate.trim();
    }
  }

  if (rawText.trim().length > 0) {
    return rawText.trim();
  }

  throw new Error("Receipt OCR service returned no text.");
}

export async function callScraperService(params: {
  serviceUrl: string;
  url: string;
}): Promise<string | null> {
  return withTimeout("The page reader", SCRAPER_TIMEOUT_MS, async (signal) => {
    const response = await fetch(new URL("/scrape", params.serviceUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: params.url }),
      signal
    });

    if (!response.ok) return null;

    const body = await response.json() as { html?: unknown };
    return typeof body.html === "string" ? body.html : null;
  });
}

async function serviceError(service: string, response: Response) {
  const text = await response.text().catch(() => "");
  return new Error(`${service} error: ${response.status}${text ? `: ${text}` : ""}`);
}

function tryParseJson(value: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const APP = path.resolve(__dirname, "../app");

function pagesUnder(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return pagesUnder(full);
    return entry.name === "page.tsx" ? [directory] : [];
  });
}

function loadingFilesAbove(directory: string): string[] {
  const found: string[] = [];
  for (let current = directory; current.startsWith(APP); current = path.dirname(current)) {
    const file = path.join(current, "loading.tsx");
    if (existsSync(file)) found.push(path.relative(APP, file));
  }
  return found;
}

// Each loading file is a separate Suspense boundary, so two on one route show
// two skeletons in turn, and none leaves the click without an answer.
describe("loading files", () => {
  it.each(pagesUnder(path.join(APP, "(app)")).map((page) => path.relative(APP, page)))(
    "%s has exactly one skeleton",
    (page) => expect(loadingFilesAbove(path.join(APP, page))).toHaveLength(1)
  );

  it.each(pagesUnder(path.join(APP, "(auth)")).map((page) => path.relative(APP, page)))(
    "%s keeps the current screen still",
    (page) => expect(loadingFilesAbove(path.join(APP, page))).toHaveLength(0)
  );
});

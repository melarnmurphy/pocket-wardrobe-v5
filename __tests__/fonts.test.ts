import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("fonts", () => {
  it.each(["app/globals.css", "app/marketing.module.css"])("%s reaches each stored font by its variable", (path) => {
    // Next.js gives a stored font its own family name, so the plain name finds nothing.
    const declarations = read(path).match(/font(-family)?:[^;}]+/g) ?? [];
    const direct = declarations.filter((rule) => /Karla|Bodoni|Abril|Plex/.test(rule) && !rule.includes("var(--font-"));
    expect(declarations.length).toBeGreaterThan(0);
    expect(direct).toEqual([]);
  });

  it("does not download fonts during a build", () => {
    expect(read("app/layout.tsx")).not.toContain("next/font/google");
  });
});

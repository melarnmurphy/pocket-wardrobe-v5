import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import config from "@/vercel.json";

describe("the Vercel deployment", () => {
  it("keeps the Python service off the public internet", () => {
    expect(config.rewrites).toEqual([{ source: "/(.*)", destination: { service: "web" } }]);
  });

  it("gives the website the private address in the variable it reads", () => {
    expect(config.services.web.bindings).toEqual([
      { type: "service", service: "backend", format: "url", env: "BACKEND_URL" }
    ]);
  });

  it("runs beside the database, which is in Singapore", () => {
    expect(config.regions).toEqual(["sin1"]);
  });

  it("points at a Python entry file that exists", () => {
    const { root, entrypoint } = config.services.backend;
    expect(existsSync(join(process.cwd(), root, `${entrypoint.split(":")[0]}.py`))).toBe(true);
  });
});

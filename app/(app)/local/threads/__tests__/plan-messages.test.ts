import { describe, expect, it } from "vitest";
import { findPlanMessages } from "@/app/local/threads/plan-messages";

const read = (...steps: string[]) =>
  findPlanMessages(
    steps.map((body, index) => ({
      id: String(index),
      kind: body === "plan" ? ("handover proposal" as const) : body === "hello" ? ("text" as const) : ("system" as const),
      body
    }))
  );

describe("findPlanMessages", () => {
  it.each([
    ["nothing yet", ["hello"], null, null],
    ["a proposal that was replaced", ["plan", "plan"], "1", null],
    ["an agreed plan", ["plan", "handover agreed", "hello"], "0", null],
    ["a change waiting for an answer", ["plan", "handover agreed", "plan"], "0", "2"],
    ["a change replaced by another", ["plan", "handover agreed", "plan", "plan"], "0", "3"],
    ["a change that was agreed", ["plan", "handover agreed", "plan", "handover agreed"], "2", null],
    ["a change that was declined", ["plan", "handover agreed", "plan", "handover declined"], "0", null],
    ["a change that was withdrawn", ["plan", "handover agreed", "plan", "suggested change withdrawn"], "0", null],
    ["a new plan after a cancelled one", ["plan", "handover agreed", "handover cancelled", "plan"], "3", null]
  ])("follows %s", (_name, steps, plan, change) => {
    expect(read(...steps)).toEqual({ plan, change });
  });
});

// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StyleRuleTemplateForm } from "@/components/style-rule-template-form";
import { RULE_TEMPLATES } from "@/lib/domain/style-rules/templates";

afterEach(cleanup);

describe("StyleRuleTemplateForm", () => {
  it("sends the completed sentence as a rule", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ match: null }))));
    const action = vi.fn(async (state: unknown, data: FormData) => (void data, { status: "success" as const, message: "Saved." }));
    const template = RULE_TEMPLATES.find((candidate) => candidate.blanks.every((blank) => blank.kind === "text"))!;
    render(<StyleRuleTemplateForm action={action as never} />);
    fireEvent.click(screen.getByRole("button", { name: "add a rule" }));
    fireEvent.click(screen.getByRole("button", { name: template.sentence.replace(/___/g, "...") }));

    const save = screen.getByRole("button", { name: "save the rule" });
    expect(save).toBeDisabled();
    const [first, second] = screen.getAllByRole("textbox");
    fireEvent.change(first, { target: { value: "blazer" } });
    fireEvent.change(second, { target: { value: "jeans" } });
    fireEvent.click(save);

    await waitFor(() => expect(action).toHaveBeenCalled());
    const sent = Object.fromEntries(action.mock.calls[0][1]);
    expect(sent).toMatchObject({
      rule_type: template.rule_type,
      predicate: template.predicate,
      subject_value: "blazer",
      object_value: "jeans",
      active: "on"
    });
    expect(sent.explanation).toContain("blazer");
    expect(sent.explanation).not.toMatch(/[\u2013\u2014]/);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    vi.unstubAllGlobals();
  });
});

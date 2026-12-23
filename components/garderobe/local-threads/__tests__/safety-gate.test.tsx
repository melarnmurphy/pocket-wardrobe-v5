// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSafetyGate, type SafetyRecord } from "@/components/garderobe/local-threads/safety-gate";

const actions = vi.hoisted(() => ({
  confirmAgeAction: vi.fn(async () => {}),
  declineAgeAction: vi.fn(async () => {}),
  markSafetyBriefSeenAction: vi.fn(async () => {})
}));
vi.mock("@/app/local/actions", () => actions);

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

const DONE: SafetyRecord = { ageConfirmed: true, ageDeclined: false, briefSeen: true };
const refusal = (code: string) => ({ status: "error" as const, code, message: "refused" });
const success = { status: "success" as const };

function setUp(record: SafetyRecord, action: () => Promise<typeof success | ReturnType<typeof refusal>>) {
  const finished = vi.fn();
  function Host() {
    const gate = useSafetyGate(record);
    return (
      <>
        <input aria-label="words" />
        <button onClick={async () => finished(await gate.run(action))}>go</button>
        {gate.dialogs}
      </>
    );
  }
  render(<Host />);
  fireEvent.change(screen.getByLabelText("words"), { target: { value: "hello" } });
  fireEvent.click(screen.getByText("go"));
  return finished;
}

const press = (name: string) => act(async () => fireEvent.click(screen.getByRole("button", { name })));

describe("useSafetyGate", () => {
  it("runs at once for someone who has answered", async () => {
    const finished = setUp(DONE, async () => success);
    await waitFor(() => expect(finished).toHaveBeenCalledWith(success));
  });

  it("asks for age, then shows the brief, then runs the action once", async () => {
    const action = vi.fn(async () => success);
    const finished = setUp({ ageConfirmed: false, ageDeclined: false, briefSeen: false }, action);
    expect(action).not.toHaveBeenCalled();
    await press("I'm 18 or over");
    await press("got it");
    await waitFor(() => expect(finished).toHaveBeenCalledWith(success));
    expect(action).toHaveBeenCalledOnce();
    expect(actions.confirmAgeAction).toHaveBeenCalledOnce();
    expect(actions.markSafetyBriefSeenAction).toHaveBeenCalledOnce();
  });

  it("asks and tries again when the API needs an age, without losing the form", async () => {
    const action = vi.fn().mockResolvedValueOnce(refusal("age_check_required")).mockResolvedValueOnce(success);
    const finished = setUp(DONE, action);
    await screen.findByText("confirm you're 18 or over");
    await press("I'm 18 or over");
    await waitFor(() => expect(finished).toHaveBeenCalledWith(success));
    expect(action).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText("words")).toHaveValue("hello");
  });

  it("explains a refusal for someone under 18 and does not try again", async () => {
    const action = vi.fn(async () => refusal("age_restricted"));
    const finished = setUp(DONE, action);
    await screen.findByText("selling and messaging need an adult");
    expect(screen.getByText("refused")).toBeInTheDocument();
    expect(screen.queryByText(/If you answered by mistake/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "I'm 18 or over" })).not.toBeInTheDocument();
    await press("ok");
    await waitFor(() => expect(finished).toHaveBeenCalledWith(null));
    expect(action).toHaveBeenCalledOnce();
  });

  it("records an answer of under 18 and never runs the action", async () => {
    const action = vi.fn(async () => success);
    const finished = setUp({ ...DONE, ageConfirmed: false }, action);
    await press("I'm under 18");
    expect(screen.getByText(/If you answered by mistake/)).toBeInTheDocument();
    await press("ok");
    await waitFor(() => expect(finished).toHaveBeenCalledWith(null));
    expect(actions.declineAgeAction).toHaveBeenCalledOnce();
    expect(action).not.toHaveBeenCalled();
  });

  it("keeps the question open when the answer cannot be saved", async () => {
    actions.confirmAgeAction.mockRejectedValueOnce(new Error("offline"));
    const action = vi.fn(async () => success);
    setUp({ ...DONE, ageConfirmed: false }, action);
    await press("I'm 18 or over");
    expect(screen.getByText("confirm you're 18 or over")).toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
  });
});

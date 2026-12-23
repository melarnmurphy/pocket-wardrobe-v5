// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ID_CHECK_CONSENT_VERSION } from "@/components/garderobe/identity/consent";
import { IdentityCheckPanel } from "@/components/garderobe/identity/identity-check-panel";
import { leaveFor } from "@/components/garderobe/identity/leave-for";
import { POLL_DELAYS_MS } from "@/components/garderobe/identity/use-identity-check";

vi.mock("@/components/garderobe/identity/leave-for", () => ({ leaveFor: vi.fn() }));
const confirmAge = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/app/local/actions", () => ({
  confirmAgeAction: confirmAge,
  declineAgeAction: vi.fn(async () => {}),
  markSafetyBriefSeenAction: vi.fn(async () => {})
}));

const NONE = { available: true, status: "none", failure_reason: null, checked_on: null, mode: "live" } as const;
const PENDING = { ...NONE, status: "pending" } as const;
const VERIFIED = { ...NONE, status: "verified", checked_on: "2026-12-23" } as const;
const FAILED = { ...NONE, status: "failed", failure_reason: "document_expired" } as const;
const STRIPE = "https://verify.stripe.com/start/test";

const read = vi.fn();
const start = vi.fn();
const remove = vi.fn();

function renderPanel(check: object, answers: { ageConfirmed?: boolean; ageDeclined?: boolean } = {}) {
  return render(
    <IdentityCheckPanel
      initialCheck={check as never}
      ageConfirmed={answers.ageConfirmed ?? true}
      ageDeclined={answers.ageDeclined ?? false}
      readAction={read}
      startAction={start}
      removeAction={remove}
    />
  );
}

function agree() {
  fireEvent.click(screen.getByRole("button", { name: "check my ID" }));
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "go to Stripe" }));
}

const advance = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
/** One step for each wait, because the next wait starts only once React has taken in the last answer. */
async function pollThrough(delays = POLL_DELAYS_MS) {
  for (const delay of delays) await advance(delay);
}
const TOTAL_WAIT = POLL_DELAYS_MS.reduce((total, delay) => total + delay, 0);

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
beforeEach(() => {
  vi.resetAllMocks();
  read.mockResolvedValue(PENDING);
  start.mockResolvedValue({ status: "success", url: STRIPE });
  remove.mockResolvedValue({ status: "success" });
});

describe("each state", () => {
  it("shows nothing where the check is not available", () => {
    const { container } = renderPanel({ ...NONE, available: false });
    expect(container).toBeEmptyDOMElement();
  });

  it("invites without pressing", () => {
    renderPanel(NONE);
    expect(screen.getByRole("status")).toHaveTextContent("You can buy and sell without it.");
    expect(screen.queryByText("test mode")).not.toBeInTheDocument();
  });

  it("gives the date and the badge once verified, with no way to start another", () => {
    renderPanel(VERIFIED);
    expect(screen.getByRole("status")).toHaveTextContent("Your ID was checked on 23 December 2026.");
    expect(screen.queryByRole("button", { name: /check my ID|again/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ID checked" })).toBeInTheDocument();
  });

  it.each([
    ["declined", /did not have your agreement/],
    ["document_expired", /out of date/],
    ["document_unreadable", /could not read the ID/],
    ["document_unsupported", /could not use that ID/],
    ["selfie_mismatch", /could not match the selfie/],
    ["other", /could not be finished this time/],
    [null, /could not be finished this time/]
  ])("explains a %s failure, without making a trading promise the panel cannot keep", (failure_reason, reason) => {
    renderPanel({ ...FAILED, failure_reason });
    expect(screen.getByRole("status")).toHaveTextContent(reason);
    expect(screen.getByRole("status")).toHaveTextContent("nobody else sees that you tried");
    fireEvent.click(screen.getByRole("button", { name: "try again" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("tells someone under 18 what stops, what does not, and how to correct it", () => {
    renderPanel({ ...FAILED, failure_reason: "under_18" });
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("you can't buy or sell on Garderobe until you are 18");
    expect(status).toHaveTextContent("Your wardrobe still works as usual.");
    expect(status).toHaveTextContent("If that is wrong, or once you turn 18, check again");
    expect(screen.getByRole("button", { name: "check again" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "remove my ID check" })).not.toBeInTheDocument();
  });

  it("does not call a test check a real one", () => {
    renderPanel({ ...VERIFIED, mode: "test" });
    expect(screen.getByRole("status")).toHaveTextContent("no real ID was checked");
    expect(screen.getByRole("button", { name: "ID checked (test)" })).toBeInTheDocument();
  });

  it.each([NONE, PENDING, VERIFIED, FAILED])("marks test mode beside $status", (check) => {
    renderPanel({ ...check, mode: "test" });
    expect(screen.getByText("test mode")).toBeInTheDocument();
  });
});

describe("consent", () => {
  it("asks before anything happens, with the box unticked", async () => {
    renderPanel(NONE);
    fireEvent.click(screen.getByRole("button", { name: "check my ID" }));
    const dialog = within(screen.getByRole("dialog", { name: "check your ID with Stripe" }));
    for (const fact of [
      /This is optional/,
      /biometric information/,
      /Garderobe never receives the ID or the selfie/,
      /We keep the result, its date and the method/,
      /ask Stripe to delete the ID and the selfie. That can take Stripe several days/,
      /other people see an .ID checked. badge and the date/,
      /You can remove the check from your account, and the badge goes with it/,
      /under 18, you can't buy or sell here until a later check/
    ]) {
      expect(dialog.getByText(fact)).toBeInTheDocument();
    }
    expect(dialog.getByRole("checkbox")).not.toBeChecked();
    const go = dialog.getByRole("button", { name: "go to Stripe" });
    expect(go).toBeDisabled();
    fireEvent.click(go);
    expect(start).not.toHaveBeenCalled();

    fireEvent.click(dialog.getByRole("checkbox"));
    fireEvent.click(go);
    await waitFor(() => expect(leaveFor).toHaveBeenCalledWith(STRIPE));
    expect(start).toHaveBeenCalledExactlyOnceWith(ID_CHECK_CONSENT_VERSION);
  });

  it("forgets the tick after 'not now'", () => {
    renderPanel(NONE);
    fireEvent.click(screen.getByRole("button", { name: "check my ID" }));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "not now" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "check my ID" }));
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(start).not.toHaveBeenCalled();
  });

  it("sends nobody to Stripe who changed their mind while it was opening", async () => {
    let respond: (value: object) => void = () => {};
    start.mockReturnValue(new Promise((resolve) => (respond = resolve)));
    renderPanel(NONE);
    agree();
    await waitFor(() => expect(start).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "not now" }));
    await act(async () => respond({ status: "success", url: STRIPE }));
    expect(leaveFor).not.toHaveBeenCalled();
  });

  it("works from the keyboard, and gives the focus back", () => {
    renderPanel(NONE);
    const opener = screen.getByRole("button", { name: "check my ID" });
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByRole("dialog")).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("shows a refusal inside the dialog", async () => {
    start.mockResolvedValue({ status: "error", code: "rate_limited", message: "Try again tomorrow." });
    renderPanel(NONE);
    agree();
    expect(await screen.findByText("Try again tomorrow.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(leaveFor).not.toHaveBeenCalled();
  });

  it("catches up when the ID was already checked elsewhere", async () => {
    start.mockResolvedValue({ status: "error", code: "conflict", message: "Already checked." });
    read.mockResolvedValue(VERIFIED);
    const toast = vi.fn();
    window.addEventListener("app-toast", toast, { once: true });
    renderPanel(NONE);
    agree();
    expect(await screen.findByRole("button", { name: "ID checked" })).toBeInTheDocument();
    expect(toast.mock.calls[0][0].detail.message).toBe("Already checked.");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("asks for the 18 or over confirmation first when there is none", async () => {
    renderPanel(NONE, { ageConfirmed: false });
    agree();
    fireEvent.click(await screen.findByRole("button", { name: "I'm 18 or over" }));
    await waitFor(() => expect(leaveFor).toHaveBeenCalledWith(STRIPE));
    expect(confirmAge).toHaveBeenCalledTimes(1);
  });
});

describe("the return from Stripe", () => {
  it("settles in place, and keeps the same status region for a screen reader", async () => {
    vi.useFakeTimers();
    read.mockResolvedValueOnce(PENDING).mockResolvedValueOnce(VERIFIED);
    renderPanel(PENDING);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Your ID is being checked.");
    await pollThrough(POLL_DELAYS_MS.slice(0, 2));

    expect(screen.getByRole("status")).toBe(status);
    expect(status).toHaveTextContent("Your ID was checked on 23 December 2026.");
    await advance(TOTAL_WAIT * 5);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("stops asking at the limit, and then leaves it to the person", async () => {
    vi.useFakeTimers();
    renderPanel(PENDING);
    expect(screen.queryByRole("button", { name: /again/ })).not.toBeInTheDocument();
    await pollThrough();
    await advance(TOTAL_WAIT * 10);
    expect(read).toHaveBeenCalledTimes(POLL_DELAYS_MS.length);
    expect(screen.getByRole("button", { name: "start again" })).toBeInTheDocument();

    read.mockResolvedValue(FAILED);
    fireEvent.click(screen.getByRole("button", { name: "look again" }));
    await advance(0);
    expect(screen.getByRole("status")).toHaveTextContent("The ID is out of date.");
  });

  it("carries on when one of the questions fails", async () => {
    vi.useFakeTimers();
    read.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(VERIFIED);
    renderPanel(PENDING);
    await pollThrough();
    expect(screen.getByRole("button", { name: "ID checked" })).toBeInTheDocument();
  });

  it("stops when the person leaves, and starts afresh when they come back", async () => {
    vi.useFakeTimers();
    const { unmount } = renderPanel(PENDING);
    await pollThrough(POLL_DELAYS_MS.slice(0, 2));
    unmount();
    read.mockClear();
    await advance(TOTAL_WAIT);
    expect(read).not.toHaveBeenCalled();

    read.mockResolvedValue(VERIFIED);
    renderPanel(PENDING);
    await advance(POLL_DELAYS_MS[0]);
    expect(screen.getByRole("button", { name: "ID checked" })).toBeInTheDocument();
  });

  it("recovers when the back button restores the page as it was left", async () => {
    renderPanel(NONE);
    agree();
    await waitFor(() => expect(leaveFor).toHaveBeenCalled());
    const event = Object.assign(new Event("pageshow"), { persisted: true });
    act(() => void window.dispatchEvent(event));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Your ID is being checked."));
  });
});

describe("removing the check", () => {
  const openDialog = () => fireEvent.click(screen.getByRole("button", { name: "remove my ID check" }));
  const confirm = () => fireEvent.click(screen.getByRole("button", { name: "remove it" }));

  it("has nothing to remove before a check", () => {
    renderPanel(NONE);
    expect(screen.queryByRole("button", { name: "remove my ID check" })).not.toBeInTheDocument();
  });

  it.each([
    [PENDING, /This ends the check/],
    [VERIFIED, /The badge disappears for everyone straight away/],
    [FAILED, /This clears the result/]
  ])("names the consequence for $status, then goes back to the invitation", async (check, consequence) => {
    renderPanel(check);
    openDialog();
    expect(screen.getByRole("dialog")).toHaveTextContent(consequence);
    expect(screen.getByRole("dialog")).toHaveTextContent("have your ID checked again");
    expect(remove).not.toHaveBeenCalled();
    confirm();
    expect(await screen.findByRole("button", { name: "check my ID" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "ID check, optional" })).toHaveFocus();
  });

  it("keeps the check when asked to", () => {
    renderPanel(VERIFIED);
    openDialog();
    fireEvent.click(screen.getByRole("button", { name: "keep it" }));
    expect(remove).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "ID checked" })).toBeInTheDocument();
  });

  it("explains calmly when it cannot be removed, and changes nothing", async () => {
    remove.mockResolvedValue({ status: "error", code: "conflict", message: "Stripe is still processing it." });
    renderPanel(FAILED);
    openDialog();
    confirm();
    const dialog = await screen.findByRole("dialog", { name: "this can't be removed yet" });
    expect(dialog).toHaveTextContent("Stripe is still processing it.");
    fireEvent.click(within(dialog).getByRole("button", { name: "ok" }));
    expect(screen.getByRole("button", { name: "try again" })).toBeInTheDocument();
  });

  it("can be tried again after any other failure", async () => {
    remove.mockRejectedValueOnce(new Error("offline"));
    renderPanel(VERIFIED);
    openDialog();
    confirm();
    expect(await screen.findByText(/could not reach the ID check/)).toBeInTheDocument();
    confirm();
    expect(await screen.findByRole("button", { name: "check my ID" })).toBeInTheDocument();
  });

  it("ignores an answer that was already on its way when the check was removed", async () => {
    vi.useFakeTimers();
    let answer: (value: object) => void = () => {};
    read.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderPanel(PENDING);
    await advance(POLL_DELAYS_MS[0]);
    openDialog();
    confirm();
    await advance(0);
    await act(async () => answer(VERIFIED));
    expect(screen.getByRole("button", { name: "check my ID" })).toBeInTheDocument();
  });
});

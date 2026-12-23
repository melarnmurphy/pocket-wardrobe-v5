// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AgeBlockedDialog, AgeCheckDialog } from "@/components/garderobe/local-threads/age-check-dialog";
import { BlockUserDialog } from "@/components/garderobe/local-threads/block-user-dialog";
import { CancelListingDialog } from "@/components/garderobe/local-threads/cancel-listing-dialog";
import { NoShowSheet } from "@/components/garderobe/local-threads/no-show-sheet";
import { OfferDecisionDialog } from "@/components/garderobe/local-threads/offer-decision-dialog";
import { ReleaseDialog } from "@/components/garderobe/local-threads/release-dialog";
import { ReportListingSheet } from "@/components/garderobe/local-threads/report-listing-sheet";

afterEach(cleanup);
const nothing = () => {};

describe("age dialogs", () => {
  it("records each answer separately, and records nothing when it is closed", () => {
    const adult = vi.fn();
    const under = vi.fn();
    const close = vi.fn();
    render(<AgeCheckDialog open onConfirmAdult={adult} onDeclineUnderage={under} onClose={close} />);

    fireEvent.click(screen.getByRole("button", { name: /dismiss/i }));
    expect(close).toHaveBeenCalledOnce();
    expect(adult).not.toHaveBeenCalled();
    expect(under).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "I'm under 18" }));
    expect(under).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "I'm 18 or over" }));
    expect(adult).toHaveBeenCalledOnce();
  });

  it("says that browsing still works for someone under 18", () => {
    render(<AgeBlockedDialog open onDismiss={nothing} />);
    expect(screen.getByText(/you can still look through everything nearby/i)).toBeInTheDocument();
  });
});

describe("dialogs that end something", () => {
  it("says what blocking does, and that the other person is not told", () => {
    render(<BlockUserDialog open counterpartName="sam" onConfirm={nothing} onClose={nothing} />);
    expect(screen.getByText(/cancels any handover between you.*they will not be told/i)).toBeInTheDocument();
  });

  it.each([
    [{ openThreads: 0, hasHandover: false }, /nobody nearby will see it/i],
    [{ openThreads: 1, hasHandover: false }, /the open conversation about this piece closes/i],
    [{ openThreads: 3, hasHandover: false }, /the 3 open conversations/i],
    [{ openThreads: 1, hasHandover: true }, /the handover you arranged is cancelled/i]
  ])("says what else ends when a listing comes down: %o", (props, words) => {
    render(<CancelListingDialog open {...props} onConfirm={nothing} onClose={nothing} />);
    expect(screen.getByText(words)).toBeInTheDocument();
  });

  it("names the amount when an offer ends", () => {
    const props = { open: true, counterpartName: "sam", offerCents: 18500, onConfirm: nothing, onClose: nothing };
    const { rerender } = render(<OfferDecisionDialog {...props} variant="decline" />);
    expect(screen.getByText(/closes sam's offer of A\$185/)).toBeInTheDocument();
    rerender(<OfferDecisionDialog {...props} variant="withdraw" />);
    expect(screen.getByText(/removes your offer of A\$185 to sam/)).toBeInTheDocument();
  });

  it.each([
    ["seller", /goes back on sale nearby/i, "release it"],
    ["buyer", /somebody else can buy it/i, "let it go"]
  ] as const)("names what releasing means for the %s", (myRole, words, label) => {
    const confirm = vi.fn();
    render(<ReleaseDialog open myRole={myRole} counterpartName="sam" onConfirm={confirm} onClose={nothing} />);
    expect(screen.getByText(words)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: label }));
    expect(confirm).toHaveBeenCalledOnce();
  });

  it("shows a missed meeting in Adelaide time", () => {
    render(
      <NoShowSheet
        open
        counterpartName="sam"
        placeName="norwood library"
        at="2027-01-09T03:30:00.000Z"
        onReport={nothing}
        onClose={nothing}
      />
    );
    expect(screen.getByText(/due at norwood library at 2:00 pm on saturday 9 january/i)).toBeInTheDocument();
  });
});

describe("ReportListingSheet", () => {
  const choose = (reason: string) =>
    fireEvent.change(screen.getByLabelText("what is wrong"), { target: { value: reason } });
  const send = () => fireEvent.click(screen.getByRole("button", { name: "send report" }));

  it("sends the reason with the detail, then closes", async () => {
    const submit = vi.fn(async () => {});
    const close = vi.fn();
    render(<ReportListingSheet open onSubmit={submit} onClose={close} />);
    choose("spam");
    fireEvent.change(screen.getByLabelText("what happened"), { target: { value: " same photo ten times " } });
    send();
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(submit).toHaveBeenCalledWith("spam: same photo ten times");
  });

  it("asks for words when the reason is something else, and keeps them when sending fails", async () => {
    const submit = vi.fn(async () => {
      throw new Error("You have sent several reports. Try again later.");
    });
    render(<ReportListingSheet open onSubmit={submit} onClose={nothing} />);
    choose("something else");
    send();
    expect(await screen.findByText("Say what is wrong in a few words.")).toBeInTheDocument();
    expect(submit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("what happened"), { target: { value: "asked for my address" } });
    send();
    expect(await screen.findByText(/several reports/)).toBeInTheDocument();
    expect(screen.getByLabelText("what happened")).toHaveValue("asked for my address");
  });
});

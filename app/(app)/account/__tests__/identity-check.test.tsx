// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  readIdentityCheckAction,
  removeIdentityCheckAction,
  startIdentityCheckAction
} from "@/app/account/identity-actions";
import { IdentityCheck } from "@/app/account/identity-check";
import { ID_CHECK_CONSENT_VERSION } from "@/components/garderobe/identity/consent";
import { getIdentityCheck, removeIdentityCheck, startIdentityCheck } from "@/lib/backend";
import { BackendError } from "@/lib/backend/errors";

vi.mock("@/lib/backend", () => ({
  getIdentityCheck: vi.fn(),
  removeIdentityCheck: vi.fn(),
  startIdentityCheck: vi.fn()
 }));
vi.mock("@/app/local/actions", () => ({}));

const NONE = { available: true, status: "none", failure_reason: null, checked_on: null, mode: "test" } as const;
const profile = { age_confirmed_at: "2026-01-01T00:00:00Z", age_declined_at: null };

afterEach(cleanup);
beforeEach(() => vi.resetAllMocks());

describe("the section on the account page", () => {
  it("shows the check", async () => {
    render(await IdentityCheck({ check: Promise.resolve(NONE), profile, isReturning: false }));
    expect(screen.getByRole("heading", { name: "ID check, optional" })).toBeInTheDocument();
  });

  it("shows nothing when the check is switched off or cannot be read", async () => {
    vi.mocked(getIdentityCheck).mockRejectedValue(new Error("connect ECONNREFUSED"));
    expect(await IdentityCheck({ check: readIdentityCheckAction(), profile, isReturning: false })).toBeNull();
    expect(await IdentityCheck({ check: Promise.resolve({ ...NONE, available: false }), profile, isReturning: false })).toBeNull();
  });
});

describe("back from Stripe while the API cannot be reached", () => {
  it("says so, then shows the check once a retry gets through", async () => {
    vi.mocked(getIdentityCheck).mockRejectedValue(new Error("connect ECONNREFUSED"));
    render(await IdentityCheck({ check: readIdentityCheckAction(), profile, isReturning: true }));
    expect(screen.getByRole("status")).toHaveTextContent("What you did at Stripe is not lost.");

    const retry = screen.getByRole("button", { name: "look again" });
    fireEvent.click(retry);
    await waitFor(() => expect(retry).not.toHaveAttribute("aria-busy"));
    expect(screen.getByRole("status")).toHaveTextContent("could not reach the ID check");

    vi.mocked(getIdentityCheck).mockResolvedValue({ ...NONE, status: "verified", checked_on: "2026-12-23" });
    fireEvent.click(retry);
    expect(await screen.findByRole("button", { name: "ID checked (test)" })).toBeInTheDocument();
  });
});

describe("removing a check", () => {
  it("passes on a refusal in the API's own words", async () => {
    vi.mocked(removeIdentityCheck).mockRejectedValue(new BackendError("conflict", "This result stays."));
    expect(await removeIdentityCheckAction()).toEqual({ status: "error", code: "conflict", message: "This result stays." });
    vi.mocked(removeIdentityCheck).mockResolvedValue(undefined);
    expect(await removeIdentityCheckAction()).toEqual({ status: "success" });
  });
});

describe("starting a check", () => {
  it("sends the version of the wording that was agreed to", async () => {
    vi.mocked(startIdentityCheck).mockResolvedValue({ url: "https://verify.stripe.com/start/x" });
    expect(await startIdentityCheckAction(ID_CHECK_CONSENT_VERSION)).toEqual({
      status: "success",
      url: "https://verify.stripe.com/start/x"
    });
    expect(startIdentityCheck).toHaveBeenCalledWith(ID_CHECK_CONSENT_VERSION);
  });

  it("refuses older wording, so consent is never recorded for something nobody read", async () => {
    expect(await startIdentityCheckAction("2020-01-01")).toMatchObject({ status: "error", code: "invalid" });
    expect(startIdentityCheck).not.toHaveBeenCalled();
  });

  it("passes on the reason for a refusal", async () => {
    vi.mocked(startIdentityCheck).mockRejectedValue(new BackendError("rate_limited", "Try again tomorrow."));
    expect(await startIdentityCheckAction(ID_CHECK_CONSENT_VERSION)).toEqual({
      status: "error",
      code: "rate_limited",
      message: "Try again tomorrow."
    });
  });
});

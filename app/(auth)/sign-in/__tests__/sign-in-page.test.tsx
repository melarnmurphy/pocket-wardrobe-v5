// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const actions = vi.hoisted(() => ({
  signInWithPasswordAction: vi.fn(),
  signInWithMagicLinkAction: vi.fn(),
  signUpWithPasswordAction: vi.fn(),
  sendPasswordResetAction: vi.fn()
}));
vi.mock("@/app/auth/actions", () => actions);

import SignInPage from "../page";
import SignUpPage from "../../sign-up/page";

afterEach(cleanup);
beforeEach(() => vi.clearAllMocks());

const showSignIn = async (params: Record<string, string | string[]>) =>
  render(await SignInPage({ searchParams: Promise.resolve(params) }));
const showSignUp = async (params: Record<string, string | string[]>) =>
  render(await SignUpPage({ searchParams: Promise.resolve(params) }));

describe("sign-in page", () => {
  it("shows an error from a failed link", async () => {
    await showSignIn({ error: "link_expired" });
    expect(screen.getByRole("alert")).toHaveTextContent(/expired or was already used/i);
  });

  it("shows a notice", async () => {
    await showSignIn({ notice: "email_confirmed" });
    expect(screen.getByRole("status")).toHaveTextContent(/your email is confirmed/i);
  });

  it("does not repeat unrecognised text from the URL", async () => {
    await showSignIn({ error: "Your account is locked. Call 1300 000 000." });
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong. Please try again.");
    expect(screen.queryByText(/1300/)).not.toBeInTheDocument();
  });

  it("opens the reset form in reset mode", async () => {
    await showSignIn({ mode: "reset" });
    expect(screen.getByRole("button", { name: "Email password reset link" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign in" })).not.toBeInTheDocument();
  });

  it("carries the requested page and drops an unsafe one", async () => {
    const { container, unmount } = await showSignIn({ next: "/outfits" });
    expect(container.querySelector<HTMLInputElement>('input[name="next"]')?.value).toBe("/outfits");
    unmount();
    const unsafe = await showSignIn({ next: "//evil.com" });
    expect(unsafe.container.querySelector<HTMLInputElement>('input[name="next"]')?.value).toBe("");
  });

  it("shows a wrong password in place and keeps the email", async () => {
    actions.signInWithPasswordAction.mockResolvedValue({
      error: "Wrong email or password. Try again, or reset it below.",
      email: "mia@morrow.studio"
    });
    const { container } = await showSignIn({});
    const form = screen.getByRole("button", { name: "Sign in" }).closest("form")!;
    fireEvent.submit(form);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/wrong email or password/i));
    expect(container.querySelector<HTMLInputElement>('input[name="email"]')?.defaultValue).toBe("mia@morrow.studio");
  });

  it("changes only the button label while signing in", async () => {
    // React holds back later transitions while an action is pending, so it is settled at the end.
    let settle = (_state: null) => {};
    actions.signInWithPasswordAction.mockReturnValue(new Promise((resolve) => (settle = resolve)));
    await showSignIn({});
    const button = screen.getByRole("button", { name: "Sign in" });
    fireEvent.submit(button.closest("form")!);
    await waitFor(() => expect(button).toHaveTextContent("Signing in…"));
    expect(button.children).toHaveLength(0);
    settle(null);
    await waitFor(() => expect(button).toHaveTextContent("Sign in"));
  });
});

describe("sign-up page", () => {
  it("states the age rule beside the date of birth before anything is submitted", async () => {
    await showSignUp({});
    expect(screen.getByLabelText("date of birth")).toHaveAccessibleDescription(/16 or over/);
  });

  it("leaves the suburb to onboarding", async () => {
    await showSignUp({});
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("shows an error from a failed confirmation link", async () => {
    await showSignUp({ error: "link_expired" });
    expect(screen.getByRole("alert")).toHaveTextContent(/expired or was already used/i);
  });

  it("shows a rejected sign-up in place and keeps what was typed", async () => {
    actions.signUpWithPasswordAction.mockResolvedValue({
      error: "Passwords do not match.",
      email: "mia@morrow.studio",
      values: { name: "Mia", dateOfBirth: "1990-01-01" }
    });
    const { container } = await showSignUp({});
    fireEvent.submit(screen.getByRole("button", { name: "Create account" }).closest("form")!);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Passwords do not match."));
    expect(container.querySelector<HTMLInputElement>('input[name="name"]')?.defaultValue).toBe("Mia");
  });
});

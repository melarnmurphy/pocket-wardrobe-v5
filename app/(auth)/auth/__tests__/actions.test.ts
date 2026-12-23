import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, completeSignIn, cookieJar } = vi.hoisted(() => ({
  cookieJar: { values: new Map<string, string>(), set: vi.fn() },
  auth: {
    signInWithPassword: vi.fn(),
    signInWithOtp: vi.fn(),
    signUp: vi.fn(),
    updateUser: vi.fn(),
    resetPasswordForEmail: vi.fn()
  },
  completeSignIn: vi.fn()
}));

class Redirected extends Error {
  constructor(readonly to: string) {
    super(`redirected to ${to}`);
  }
}

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirected(to);
  }
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ origin: "http://localhost:3000" }),
  cookies: async () => ({ has: (name: string) => cookieJar.values.has(name), set: cookieJar.set })
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth }) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(), RateLimitError: class extends Error {} }));
vi.mock("@/lib/domain/auth/destination", () => ({ completeSignIn }));

import {
  sendPasswordResetAction,
  signInWithMagicLinkAction,
  signInWithPasswordAction,
  signUpWithPasswordAction,
  updatePasswordAction
} from "@/app/auth/actions";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const user = { id: "u1", identities: [{}] };

beforeEach(() => {
  vi.clearAllMocks();
  cookieJar.values.clear();
  cookieJar.set.mockImplementation((name: string, value: string) => cookieJar.values.set(name, value));
  completeSignIn.mockResolvedValue("/wardrobe");
});

describe("account actions", () => {
  it("signs in with one redirect to the decided destination", async () => {
    auth.signInWithPassword.mockResolvedValue({ data: { user }, error: null });
    await expect(
      signInWithPasswordAction(null, form({ email: "mia@morrow.studio", password: "secret", next: "/outfits" }))
    ).rejects.toMatchObject({ to: "/wardrobe" });
    expect(completeSignIn).toHaveBeenCalledWith(expect.anything(), user, "/outfits");
  });

  it("returns a wrong password to the form without navigating", async () => {
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: "Invalid login credentials" } });
    await expect(
      signInWithPasswordAction(null, form({ email: "mia@morrow.studio", password: "wrong" }))
    ).resolves.toEqual({ error: "Wrong email or password. Try again, or reset it below.", email: "mia@morrow.studio" });
  });

  it("returns an invalid email to the form instead of crashing", async () => {
    await expect(signInWithPasswordAction(null, form({ email: "mia", password: "x" }))).resolves.toMatchObject({
      error: "Enter a valid email address."
    });
  });

  it("continues straight on after a password reset", async () => {
    auth.updateUser.mockResolvedValue({ data: { user }, error: null });
    await expect(
      updatePasswordAction(null, form({ password: "long-enough", confirm_password: "long-enough", next: "/outfits" }))
    ).rejects.toMatchObject({ to: "/wardrobe" });
  });

  it("offers a new reset link when the old session has gone", async () => {
    auth.updateUser.mockResolvedValue({ data: {}, error: { name: "AuthSessionMissingError", message: "missing" } });
    await expect(
      updatePasswordAction(null, form({ password: "long-enough", confirm_password: "long-enough" }))
    ).rejects.toMatchObject({ to: "/sign-in?mode=reset&error=session_missing" });
  });

  it("sends a reset link that returns through the password page and drops an unsafe path", async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    await expect(
      sendPasswordResetAction(null, form({ email: "mia@morrow.studio", next: "//evil.com" }))
    ).resolves.toEqual({ resetSent: true, email: "mia@morrow.studio" });
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("mia@morrow.studio", {
      redirectTo: "http://localhost:3000/auth/callback?next=%2Fauth%2Fset-password"
    });
  });

  it("tells someone who already has an account", async () => {
    auth.signUp.mockResolvedValue({ data: { user: { id: "u1", identities: [] }, session: null }, error: null });
    await expect(
      signUpWithPasswordAction(
        null,
        form({
          email: "mia@morrow.studio",
          name: "Mia",
          date_of_birth: "1990-01-01",
          password: "long-enough",
          confirm_password: "long-enough"
        })
      )
    ).resolves.toMatchObject({ duplicate: true, email: "mia@morrow.studio" });
  });
});

describe("creating an account", () => {
  it("sends the name and date of birth, and leaves the suburb to onboarding", async () => {
    auth.signUp.mockResolvedValue({ data: { user, session: {} }, error: null });
    completeSignIn.mockResolvedValue("/onboarding");
    await expect(
      signUpWithPasswordAction(
        null,
        form({
          email: "mia@morrow.studio",
          name: "Mia",
          date_of_birth: "1990-01-01",
          password: "long-enough",
          confirm_password: "long-enough"
        })
      )
    ).rejects.toMatchObject({ to: "/onboarding" });
    expect(auth.signUp.mock.calls[0][0].options.data).toEqual({ local_name: "Mia", date_of_birth: "1990-01-01" });
  });
});

describe("minimum age", () => {
  const TOO_YOUNG = "You need to be 16 or over to have a Garderobe account.";
  const details = {
    email: "mia@morrow.studio",
    name: "Mia",
    password: "long-enough",
    confirm_password: "long-enough"
  };
  const recent = `${new Date().getFullYear() - 10}-01-01`;
  const signUp = (dateOfBirth: string, rest: Record<string, string> = details) =>
    signUpWithPasswordAction(null, form({ ...rest, date_of_birth: dateOfBirth }));

  it("refuses someone under 16 before an account is created, and keeps the other fields", async () => {
    await expect(signUp(recent)).resolves.toEqual({
      error: TOO_YOUNG,
      email: "mia@morrow.studio",
      values: { name: "Mia", dateOfBirth: "" }
    });
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("keeps refusing on that browser for a day, without storing the date", async () => {
    await signUp(recent);
    const [, value, options] = cookieJar.set.mock.calls[0];
    expect(value).toBe("1");
    expect(options).toMatchObject({ httpOnly: true, maxAge: 86_400, sameSite: "lax" });

    await expect(signUp("1990-01-01")).resolves.toMatchObject({ error: TOO_YOUNG });
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("notices the age even when another field is wrong", async () => {
    await expect(signUp(recent, { ...details, confirm_password: "different" })).resolves.toMatchObject({
      error: TOO_YOUNG
    });
  });

  it("asks again for a date that cannot be right, without blocking the browser", async () => {
    await expect(signUp("1026-05-01")).resolves.toMatchObject({ error: "Enter a valid date of birth." });
    expect(cookieJar.set).not.toHaveBeenCalled();
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("still lets an existing account sign in on a refused browser", async () => {
    await signUp(recent);
    auth.signInWithPassword.mockResolvedValue({ data: { user }, error: null });
    await expect(
      signInWithPasswordAction(null, form({ email: "mia@morrow.studio", password: "secret" }))
    ).rejects.toMatchObject({ to: "/wardrobe" });
  });

  it("never creates an account from a magic link", async () => {
    auth.signInWithOtp.mockResolvedValue({ error: { message: "Signups not allowed for otp" } });
    await expect(signInWithMagicLinkAction(null, form({ email: "new@morrow.studio" }))).resolves.toEqual({
      error: "There is no account for that email yet. Create an account to get started.",
      email: "new@morrow.studio"
    });
    expect(auth.signInWithOtp).toHaveBeenCalledWith(
      expect.objectContaining({ options: expect.objectContaining({ shouldCreateUser: false }) })
    );
  });
});

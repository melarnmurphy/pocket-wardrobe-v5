"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, RateLimitError } from "@/lib/rate-limit";
import { ACCOUNT_AGE_MESSAGE, checkAccountAge } from "@/lib/domain/auth/age";
import { completeSignIn } from "@/lib/domain/auth/destination";
import { isDuplicateAccountMessage, looksLikeExistingAccount } from "@/lib/domain/auth/duplicate-signup";
import type { AuthFormState } from "@/lib/domain/auth/form-state";
import { authPageHref } from "@/lib/domain/auth/messages";
import { safeNextPath } from "@/lib/domain/auth/next-path";
import { mapMagicLinkError, mapSignInPasswordError } from "@/lib/domain/auth/sign-in-errors";

const emailSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.")
});

const signInWithPasswordSchema = emailSchema.extend({
  password: z.string().min(1, "Enter your password.")
});

const newPassword = z.string().min(8, "Password must be at least 8 characters.");

const signUpSchema = emailSchema
  .extend({
    name: z.string().trim().min(1, "Enter your name.").max(80),
    dateOfBirth: z
      .string()
      .trim()
      .refine((value) => checkAccountAge(value) === "allowed", "Enter a valid date of birth."),
    password: newPassword,
    confirmPassword: newPassword
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"]
  });

const updatePasswordSchema = z
  .object({ password: newPassword, confirmPassword: newPassword })
  .refine((value) => value.password === value.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"]
  });

/** Remembers a refusal for a day. The value says nothing about the person's age. */
const AGE_REFUSAL_COOKIE = "garderobe-sign-up-refused";
const AGE_REFUSAL_SECONDS = 24 * 60 * 60;

const PRODUCTION_APP_ORIGIN = "https://fashionapp5.vercel.app";
const ORIGIN_UNKNOWN = "Could not determine the sign-in return URL. Refresh and try again.";

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the details and try again.";
}

/**
 * Supabase Auth already throttles attempts, so this Redis guard fails open: an
 * unavailable limiter must not stop anyone signing in. Returns the message to
 * show when the limit has been reached.
 */
async function rateLimitMessage(action: string, requests: number, windowSeconds: number) {
  try {
    await checkRateLimit(action, requests, windowSeconds, { failClosed: false });
    return null;
  } catch (error) {
    if (error instanceof RateLimitError) return error.message;
    throw error;
  }
}

function callbackUrl(origin: string, params: { flow?: "signup"; next: string | null }) {
  const url = new URL("/auth/callback", origin);
  if (params.flow) url.searchParams.set("flow", params.flow);
  if (params.next) url.searchParams.set("next", params.next);
  return url.toString();
}

function checkEmailHref(params: { email: string; next: string | null; type?: "signup" }) {
  const query = new URLSearchParams({ email: params.email });
  if (params.type) query.set("type", params.type);
  if (params.next) query.set("next", params.next);
  return `/auth/check-email?${query}`;
}

async function getRequestOrigin() {
  if (process.env.VERCEL_ENV === "production" || process.env.VERCEL === "1") {
    return PRODUCTION_APP_ORIGIN;
  }

  const headerStore = await headers();
  const origin = headerStore.get("origin");

  if (origin) {
    // A hosted action must never email a localhost callback. This can happen
    // when a proxy forwards the browser's development origin incorrectly.
    if (process.env.VERCEL && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
      return "https://fashionapp5.vercel.app";
    }
    return origin;
  }

  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  const proto = headerStore.get("x-forwarded-proto") ?? "http";

  if (host) {
    if (process.env.VERCEL && /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) {
      return "https://fashionapp5.vercel.app";
    }
    return `${proto}://${host}`;
  }

  return null;
}

export async function signInWithMagicLinkAction(
  _state: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const next = safeNextPath(formData.get("next"));
  const parsed = emailSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { error: firstIssue(parsed.error), email: text(formData, "email") };

  const { email } = parsed.data;
  const limited = await rateLimitMessage("magic-link", 5, 600);
  if (limited) return { error: limited, email };

  const origin = await getRequestOrigin();
  if (!origin) return { error: ORIGIN_UNKNOWN, email };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    // A new account needs a checked date of birth, which this form does not ask for.
    options: { shouldCreateUser: false, emailRedirectTo: callbackUrl(origin, { next }) }
  });
  if (error) return { error: mapMagicLinkError(error.message), email };

  redirect(checkEmailHref({ email, next }) as never);
}

export async function signInWithPasswordAction(
  _state: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const parsed = signInWithPasswordSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password")
  });
  if (!parsed.success) return { error: firstIssue(parsed.error), email: text(formData, "email") };

  const { email, password } = parsed.data;
  const limited = await rateLimitMessage("sign-in-password", 10, 60);
  if (limited) return { error: limited, email };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: mapSignInPasswordError(error.message), email };

  redirect((await completeSignIn(supabase, data.user, formData.get("next"))) as never);
}

/**
 * Refuses a browser that was refused in the last day, so that trying another
 * date does not help. Returns the message to show, or null to continue.
 */
async function ageRefusal(dateOfBirth: string): Promise<string | null> {
  const cookieStore = await cookies();
  if (cookieStore.has(AGE_REFUSAL_COOKIE)) return ACCOUNT_AGE_MESSAGE;
  if (checkAccountAge(dateOfBirth) !== "under_age") return null;

  cookieStore.set(AGE_REFUSAL_COOKIE, "1", {
    httpOnly: true,
    maxAge: AGE_REFUSAL_SECONDS,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production"
  });
  return ACCOUNT_AGE_MESSAGE;
}

export async function signUpWithPasswordAction(
  _state: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const next = safeNextPath(formData.get("next"));
  const typed = {
    email: text(formData, "email"),
    values: {
      name: text(formData, "name"),
      dateOfBirth: text(formData, "date_of_birth")
    }
  };
  // Checked before the other fields, so that a mistake elsewhere cannot hide it.
  const refusal = await ageRefusal(typed.values.dateOfBirth.trim());
  if (refusal) return { ...typed, values: { ...typed.values, dateOfBirth: "" }, error: refusal };

  const parsed = signUpSchema.safeParse({
    email: typed.email,
    ...typed.values,
    password: formData.get("password"),
    confirmPassword: formData.get("confirm_password")
  });
  if (!parsed.success) return { ...typed, error: firstIssue(parsed.error) };

  const values = parsed.data;
  const limited = await rateLimitMessage("sign-up", 10, 3600);
  if (limited) return { ...typed, error: limited };

  const origin = await getRequestOrigin();
  if (!origin) return { ...typed, error: ORIGIN_UNKNOWN };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: values.email,
    password: values.password,
    options: {
      data: {
        local_name: values.name,
        date_of_birth: values.dateOfBirth
      },
      emailRedirectTo: callbackUrl(origin, { flow: "signup", next })
    }
  });

  if (error && !isDuplicateAccountMessage(error.message)) return { ...typed, error: error.message };
  if (error || looksLikeExistingAccount(data.user)) return { ...typed, duplicate: true };

  if (data.session && data.user) {
    redirect((await completeSignIn(supabase, data.user, next)) as never);
  }

  redirect(checkEmailHref({ email: values.email, next, type: "signup" }) as never);
}

export async function sendPasswordResetAction(
  _state: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const next = safeNextPath(formData.get("next"));
  const parsed = emailSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { error: firstIssue(parsed.error), email: text(formData, "email") };

  const { email } = parsed.data;
  const limited = await rateLimitMessage("password-reset", 3, 600);
  if (limited) return { error: limited, email };

  const origin = await getRequestOrigin();
  if (!origin) return { error: ORIGIN_UNKNOWN, email };

  const supabase = await createClient();
  const setPasswordPath = next ? `/auth/set-password?next=${encodeURIComponent(next)}` : "/auth/set-password";
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: callbackUrl(origin, { next: setPasswordPath })
  });
  if (error) return { error: error.message, email };

  return { resetSent: true, email };
}

/** The reset link has already signed the person in, so they continue straight on. */
export async function updatePasswordAction(
  _state: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const next = safeNextPath(formData.get("next"));
  const parsed = updatePasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirm_password")
  });
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.updateUser({ password: parsed.data.password });

  if (error?.name === "AuthSessionMissingError") {
    redirect(authPageHref("/sign-in", { mode: "reset", next, error: "session_missing" }) as never);
  }
  if (error || !data.user) return { error: error?.message ?? "We could not save that password. Try again." };

  redirect((await completeSignIn(supabase, data.user, next)) as never);
}

export async function signOutAction() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    throw new Error(error.message);
  }

  redirect("/");
}

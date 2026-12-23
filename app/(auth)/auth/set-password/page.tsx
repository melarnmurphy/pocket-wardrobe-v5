import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getOptionalUser } from "@/lib/auth";
import { authPageHref } from "@/lib/domain/auth/messages";
import { readAuthSearchParams, type AuthSearchParams } from "@/lib/domain/auth/search-params";
import { SetPasswordForm } from "./set-password-form";

export const metadata: Metadata = { title: "Choose a password · Garderobe" };

export default async function SetPasswordPage({ searchParams }: { searchParams: AuthSearchParams }) {
  const [{ next }, user] = await Promise.all([readAuthSearchParams(searchParams), getOptionalUser()]);

  if (!user) {
    redirect(authPageHref("/sign-in", { mode: "reset", next, error: "session_missing" }) as never);
  }

  return <SetPasswordForm next={next} />;
}

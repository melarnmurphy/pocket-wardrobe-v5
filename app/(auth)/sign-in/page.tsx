import type { Metadata } from "next";
import { readAuthSearchParams, type AuthSearchParams } from "@/lib/domain/auth/search-params";
import SignInForm from "./sign-in-form";

export const metadata: Metadata = {
  title: "Sign in · Garderobe",
  description: "Sign in to your Garderobe wardrobe."
};

export default async function SignInPage({ searchParams }: { searchParams: AuthSearchParams }) {
  const { next, mode, error, notice } = await readAuthSearchParams(searchParams);

  return <SignInForm next={next} view={mode === "reset" ? "reset" : "signin"} error={error} notice={notice} />;
}

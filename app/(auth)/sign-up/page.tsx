import type { Metadata } from "next";
import { readAuthSearchParams, type AuthSearchParams } from "@/lib/domain/auth/search-params";
import SignInForm from "../sign-in/sign-in-form";

export const metadata: Metadata = {
  title: "Create account · Garderobe",
  description: "Create your Garderobe wardrobe."
};

export default async function SignUpPage({ searchParams }: { searchParams: AuthSearchParams }) {
  const { next, error, notice } = await readAuthSearchParams(searchParams);

  return <SignInForm next={next} view="create" error={error} notice={notice} />;
}

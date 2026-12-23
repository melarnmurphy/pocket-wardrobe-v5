/**
 * What an account form shows after a submission that did not navigate. Results
 * return to the form instead of the URL, so the screen stays still and no
 * personal detail ends up in browser history or server logs.
 */
export type AuthFormState = {
  error?: string;
  email?: string;
  resetSent?: boolean;
  duplicate?: boolean;
  values?: { name: string; dateOfBirth: string };
} | null;

export type AuthFormAction = (state: AuthFormState, formData: FormData) => Promise<AuthFormState>;

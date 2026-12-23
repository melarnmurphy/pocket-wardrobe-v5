import type { FormActionState } from "@/lib/ui/form-action-state";

/** The result of a form, for a form with no single field to put the message beside. */
export function FormFeedback({
  state,
  className = "mt-s14"
}: {
  state:
    | FormActionState
    | { status: "idle" | "success" | "error" | "partial" | "blocked"; message: string | null };
  className?: string;
}) {
  if (!state.message) {
    return null;
  }

  const isProblem = state.status === "error" || state.status === "partial" || state.status === "blocked";

  return (
    <p
      role={isProblem ? "alert" : "status"}
      className={`${className} border-l-2 pl-s8 text-body ${
        isProblem ? "border-danger font-medium text-danger" : "border-sage text-slate"
      }`}
    >
      {state.message}
    </p>
  );
}

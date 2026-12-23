"use client";

import { useId } from "react";
import { useFormStatus } from "react-dom";
import styles from "@/app/marketing.module.css";

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  /** A rule to state before the person submits, read out with the field. */
  hint?: string;
};

export function Field({ label, hint, ...props }: FieldProps) {
  const hintId = useId();

  return (
    <div>
      <label className={styles.authField}>
        <span>{label}</span>
        <input {...props} aria-describedby={hint ? hintId : undefined} />
      </label>
      {hint ? <p id={hintId} className="pt-2 text-[13px] leading-[1.4] text-[var(--slate)]">{hint}</p> : null}
    </div>
  );
}

export function FormError({ message }: { message?: string }) {
  return message ? <p className={styles.authInlineError} role="alert">{message}</p> : null;
}

/** Only the label changes while the form is submitting, so nothing on the screen moves. */
export function AuthSubmitButton({
  children,
  pendingLabel,
  className
}: {
  children: React.ReactNode;
  pendingLabel: string;
  className: string;
}) {
  const { pending } = useFormStatus();

  return (
    <button className={className} type="submit" disabled={pending} aria-busy={pending}>
      {pending ? pendingLabel : children}
    </button>
  );
}

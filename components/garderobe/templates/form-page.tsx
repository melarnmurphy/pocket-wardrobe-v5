import type { FormHTMLAttributes, ReactNode } from "react";
import { FieldError } from "../field";
import { PageFrame, type TemplateElement } from "./frame";

export type FormPageProps = {
  header: ReactNode;
  /** The fields, in the order a person would say them. */
  children: ReactNode;
  /** One primary PillButton with `pending`, and at most one secondary. */
  actions: ReactNode;
  /** What went wrong with the whole form. An error about one field belongs on that field. */
  error?: string | null;
  /** Help that belongs beside the fields, such as a PriceGuide or the piece being listed. */
  aside?: ReactNode;
  /** Passed to the form element: `action`, `onSubmit`, `noValidate`. */
  form?: Omit<FormHTMLAttributes<HTMLFormElement>, "children" | "className">;
  as?: TemplateElement;
};

/** One task with a form: listing a piece, adding a piece, account details. */
export function FormPage({ header, children, actions, error, aside, form, as }: FormPageProps) {
  return (
    <PageFrame as={as} width={aside ? "wide" : "reading"}>
      {header}
      <form
        {...form}
        className={`grid gap-y-s32 pt-s32 ${aside ? "md:grid-cols-12 md:gap-x-s46" : ""}`}
      >
        <div className={`flex min-w-0 flex-col gap-s32 ${aside ? "md:col-span-7" : ""}`}>{children}</div>
        {aside ? (
          <aside className="min-w-0 md:col-span-5">
            <div className="flex flex-col gap-s20 md:sticky md:top-s32">{aside}</div>
          </aside>
        ) : null}
        <div className={`flex flex-col gap-s14 border-t border-line-section pt-s20 ${aside ? "md:col-span-7" : ""}`}>
          {error ? <FieldError>{error}</FieldError> : null}
          <div className="flex flex-wrap gap-s8">{actions}</div>
        </div>
      </form>
    </PageFrame>
  );
}

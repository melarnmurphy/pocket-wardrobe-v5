import type { ReactNode } from "react";
import type { TemplateElement } from "./frame";

export type AuthPageProps = {
  title: string;
  description?: ReactNode;
  /** The picture side: a photo or a cut-out. It is left out on a phone. */
  cover?: ReactNode;
  /** The form. Its button changes label while it works, and nothing else on the page moves. */
  children: ReactNode;
  /** The other way in, such as "no wardrobe yet? start one". */
  alternate?: ReactNode;
  /** Links to privacy and terms. */
  legal?: ReactNode;
  /** The heading level, for a preview inside another page. */
  headingAs?: "h1" | "h2" | "h3" | "h4";
  as?: TemplateElement;
};

/** Signing in, starting a wardrobe or resetting a password. */
export function AuthPage({
  title,
  description,
  cover,
  children,
  alternate,
  legal,
  headingAs: Heading = "h1",
  as: Element = "main"
}: AuthPageProps) {
  return (
    <Element className={`grid ${Element === "main" ? "min-h-dvh" : ""} ${cover ? "md:grid-cols-2" : ""}`}>
      {cover ? <div className="relative hidden min-h-[560px] overflow-hidden bg-paper md:block">{cover}</div> : null}
      <div className="flex flex-col justify-between gap-s46 px-s20 py-s46 md:px-s46">
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center">
          <Heading className="text-title text-ink md:text-display">{title}</Heading>
          {description ? <div className="pt-s8 text-body text-slate">{description}</div> : null}
          <div className="pt-s32">{children}</div>
          {alternate ? <div className="pt-s20 text-body text-slate">{alternate}</div> : null}
        </div>
        {legal ? <div className="mx-auto flex w-full max-w-sm gap-s20 text-meta text-ink-meta">{legal}</div> : null}
      </div>
    </Element>
  );
}

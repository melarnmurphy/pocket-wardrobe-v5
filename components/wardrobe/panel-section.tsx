import type { ReactNode } from "react";

/** A titled part of a side panel, opened by a hairline. */
export function PanelSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-s32 border-t border-line-section pt-s20">
      <h3 className="pb-s14 text-statement text-ink">{title}</h3>
      {children}
    </section>
  );
}

/** A part of a side panel that few people need, closed until it is asked for. */
export function PanelDisclosure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="border-t border-line-section">
      <summary className="flex min-h-11 cursor-pointer items-center py-s14 text-item text-ink hover:text-oxblood">
        {title}
      </summary>
      <div className="pb-s20 pt-s4">{children}</div>
    </details>
  );
}

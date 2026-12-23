import type { ReactNode } from "react";

export type PropRow = [name: string, type: string, note?: string];

/** One catalogue entry: what it is and when to use it, its props, and the thing itself. */
export function Specimen({
  id,
  name,
  use,
  props,
  children
}: {
  id: string;
  name: string;
  use: string;
  props?: PropRow[];
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-s20 border-t border-line-section py-s32">
      <div className="grid gap-x-s46 gap-y-s20 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-4">
          <h3 className="text-statement text-ink">{name}</h3>
          <p className="pt-s8 text-body text-slate">{use}</p>
          {props ? <PropList rows={props} /> : null}
        </div>
        <div className="min-w-0 lg:col-span-8">{children}</div>
      </div>
    </section>
  );
}

function PropList({ rows }: { rows: PropRow[] }) {
  return (
    <details className="pt-s14">
      <summary className="w-fit cursor-pointer rounded-control py-s4 text-meta font-medium text-oxblood underline underline-offset-4">
        props
      </summary>
      <dl className="pt-s8">
        {rows.map(([name, type, note]) => (
          <div key={name} className="border-b border-line py-s8 text-meta">
            <dt className="gw-mono text-ink">{name}</dt>
            <dd className="gw-mono pt-s4 text-ink-meta [overflow-wrap:anywhere]">{type}</dd>
            {note ? <dd className="pt-s4 text-slate">{note}</dd> : null}
          </div>
        ))}
      </dl>
    </details>
  );
}

/** A named state inside a specimen. */
export function State({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="min-w-0 pb-s32 last:pb-0">
      <p className="pb-s8 text-meta text-ink-meta">{name}</p>
      {children}
    </div>
  );
}

/** A full-width preview of a page template, with its slots listed above it. */
export function TemplateStage({
  id,
  name,
  use,
  slots,
  flush = false,
  children
}: {
  id: string;
  name: string;
  use: string;
  slots: PropRow[];
  /** For a template that fills its frame to the bottom edge. */
  flush?: boolean;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-s20 border-t border-line-section py-s32">
      <div className="grid gap-x-s46 gap-y-s8 pb-s32 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h3 className="text-section text-ink">{name}</h3>
          <p className="pt-s8 text-body text-slate">{use}</p>
        </div>
        <dl className="grid content-start gap-x-s32 sm:grid-cols-2 lg:col-span-8">
          {slots.map(([slot, type, note]) => (
            <div key={slot} className="border-b border-line py-s8 text-meta">
              <dt className="gw-mono text-ink">
                {slot} <span className="text-ink-meta">{type}</span>
              </dt>
              {note ? <dd className="pt-s4 text-slate">{note}</dd> : null}
            </div>
          ))}
        </dl>
      </div>
      <p className="pb-s8 text-meta text-ink-meta">example content</p>
      <div className={`-mx-s20 border-y border-ink bg-cream md:mx-0 md:border-x ${flush ? "" : "pb-s32"}`}>{children}</div>
    </section>
  );
}

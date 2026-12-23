import { Specimen, State } from "./specimen";

const COLOURS: [name: string, hex: string, use: string][] = [
  ["cream", "#faf7f2", "the page"],
  ["paper", "#f2ece3", "behind a cut-out"],
  ["paper-warm", "#f3eee6", "bars that stay in view"],
  ["blush", "#f2d6cb", "a highlight, one per screen"],
  ["oxblood", "#6d2a24", "the main action, links, danger"],
  ["ink", "#1e1a17", "headings and primary text"],
  ["slate", "#6b6459", "body copy"],
  ["ink-meta", "#71685f", "small text"],
  ["sage", "#4f6350", "a good result, only"],
  ["stone", "#8b8177", "decoration, never text"]
];

const TYPE: [name: string, spec: string, sample: string][] = [
  ["text-display", "46 / 48, light", "wear more"],
  ["text-title", "34 / 36, light", "a page on a phone"],
  ["text-section", "26 / 29, light", "a section of a page"],
  ["text-statement", "21 / 26, light", "a question in a dialog"],
  ["text-item", "15 / 19", "camel wool overcoat"],
  ["text-body", "14 / 21", "Copy is set in sentences, at a size people can read."],
  ["text-meta", "12 / 17", "about 3 km, size 10"],
  ["label-caps", "10.5 / 12, semi-bold", "button labels"]
];

export function TokenSheet() {
  return (
    <>
      <Specimen
        id="colour"
        name="colour"
        use="Cream, ink and oxblood do nearly everything. Use a name as a class, such as bg-paper or text-ink-meta."
      >
        <ul className="grid grid-cols-2 gap-x-s14 gap-y-s20 sm:grid-cols-5">
          {COLOURS.map(([name, hex, use]) => (
            <li key={name}>
              <div className="h-s64 rounded-tile border border-line" style={{ background: `var(--color-${name})` }} />
              <p className="pt-s8 text-item text-ink">{name}</p>
              <p className="gw-mono pt-s4 text-meta text-ink-meta">{hex}</p>
              <p className="pt-s4 text-meta text-ink-meta">{use}</p>
            </li>
          ))}
        </ul>
        <div className="pt-s32">
          {[
            ["border-line", "ink at .11, inside lists"],
            ["border-line-section", "ink at .14, between sections"],
            ["border-line-control", "ink at .55, around anything that can be pressed or typed in"]
          ].map(([name, use]) => (
            <p key={name} className={`border-b pb-s8 pt-s14 text-meta text-ink-meta ${name}`}>
              <span className="gw-mono text-ink">{name}</span> {use}
            </p>
          ))}
        </div>
      </Specimen>

      <Specimen id="type" name="type" use="Karla throughout. Each class carries its own line height, weight and tracking. Titles are lowercase and copy is in sentences.">
        <dl>
          {TYPE.map(([name, spec, sample]) => (
            <div key={name} className="grid items-baseline gap-x-s20 gap-y-s4 border-b border-line py-s14 sm:grid-cols-[1fr_190px]">
              <dd className={`text-ink ${name}`}>{sample}</dd>
              <dt className="text-meta text-ink-meta sm:order-last">
                <span className="gw-mono text-ink">{name}</span>
                <span className="block">{spec}</span>
              </dt>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-end gap-x-s46 gap-y-s20 pt-s32">
          {[
            ["text-numeral-sm", "A$26"],
            ["text-numeral-md", "A$40"],
            ["text-numeral-lg", "64"]
          ].map(([name, sample]) => (
            <div key={name}>
              <p className={`text-ink ${name}`}>{sample}</p>
              <p className="gw-mono pt-s8 text-meta text-ink-meta">{name}</p>
            </div>
          ))}
        </div>
      </Specimen>

      <Specimen id="space" name="space, shape, motion" use="Seven steps of space, five radii, and four movements that all stop when the device asks for less motion.">
        <State name="space: p-s14, gap-s20 and so on">
          <div className="flex flex-wrap items-end gap-s14">
            {["s4", "s8", "s14", "s20", "s32", "s46", "s64"].map((step) => (
              <div key={step}>
                <div className="bg-oxblood" style={{ width: `var(--spacing-${step})`, height: `var(--spacing-${step})` }} />
                <p className="gw-mono pt-s4 text-meta text-ink-meta">{step}</p>
              </div>
            ))}
          </div>
        </State>
        <State name="radius">
          <div className="flex flex-wrap gap-s20">
            {[
              ["tile", 3],
              ["control", 5],
              ["modal", 14],
              ["sheet", 20],
              ["pill", 100]
            ].map(([name, size]) => (
              <div key={name}>
                <div className="h-s46 w-20 border border-ink" style={{ borderRadius: `var(--radius-${name})` }} />
                <p className="pt-s4 text-meta text-ink-meta">
                  <span className="gw-mono text-ink">{name}</span> {size}
                </p>
              </div>
            ))}
          </div>
        </State>
        <State name="motion">
          <ul className="text-meta text-ink-meta">
            {[
              ["press", "150ms, on anything pressable"],
              ["slide-panel", "250ms, a sheet or side panel arriving"],
              ["animate-pop", "a dialog or toast arriving"],
              ["animate-grow", "a progress bar filling from the left"],
              ["animate-dot", "a button that is working"],
              ["animate-spin-ring", "photos being processed, never a page loading"]
            ].map(([name, use]) => (
              <li key={name} className="border-b border-line py-s8">
                <span className="gw-mono text-ink">{name}</span> {use}
              </li>
            ))}
          </ul>
        </State>
      </Specimen>
    </>
  );
}

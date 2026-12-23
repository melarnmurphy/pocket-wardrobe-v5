"use client";

import { Camera } from "lucide-react";
import { useState } from "react";
import {
  BottomSheet,
  Chip,
  CutoutTile,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  FilterBar,
  HairlineListRow,
  HandoverCard,
  ListingCard,
  MessageBubble,
  MoneyField,
  OfferCard,
  PageHeader,
  PillButton,
  PillLink,
  PillToast,
  PriceGuide,
  RadioCard,
  RadioCardGroup,
  SegmentedChips,
  Select,
  SheetAction,
  SidePanel,
  SignedOutState,
  StatBlock,
  StatGroup,
  Tag,
  TextArea,
  TextLink,
  Toggle
} from "@/components/garderobe";
import { IdCheckedBadge } from "@/components/garderobe/identity/id-checked-badge";
import { CardGrid } from "@/components/garderobe/templates";
import { EXAMPLE_GUIDES, EXAMPLE_MEETING, EXAMPLE_PIECES } from "./example-content";
import { Specimen, State } from "./specimen";
import { TemplateExamples } from "./template-examples";
import { TokenSheet } from "./token-sheet";

const INDEX: [title: string, entries: [id: string, name: string][]][] = [
  ["foundations", [["colour", "colour"], ["type", "type"], ["space", "space, shape, motion"]]],
  ["actions", [["pill-button", "PillButton"], ["chip", "Chip"], ["segmented-chips", "SegmentedChips"], ["toggle", "Toggle"]]],
  ["forms", [["field", "Field"], ["money-field", "MoneyField"], ["radio-card", "RadioCard"]]],
  ["modals", [["dialog", "Dialog"], ["bottom-sheet", "BottomSheet"], ["side-panel", "SidePanel"], ["toast", "PillToast"]]],
  ["content", [["cutout-tile", "CutoutTile"], ["tag", "Tag"], ["row", "HairlineListRow"], ["stat", "StatBlock"], ["page-header", "PageHeader"], ["filter-bar", "FilterBar"]]],
  ["resale", [["listing-card", "ListingCard"], ["price-guide", "PriceGuide"], ["message", "MessageBubble"], ["offer", "OfferCard"], ["handover", "HandoverCard"], ["id-checked", "IdCheckedBadge"]]],
  ["states", [["empty", "EmptyState"], ["error", "ErrorState"], ["signed-out", "SignedOutState"]]],
  ["templates", [["list-page", "ListPage"], ["detail-page", "DetailPage"], ["split-view", "SplitView"], ["map-list-page", "MapListPage"], ["form-page", "FormPage"], ["auth-page", "AuthPage"]]]
];

const RAIL = [
  ["/cutouts/shirt-dress-black.png", "satin slip"],
  ["/cutouts/dress-red-floral.png", "printed midi"],
  ["/cutouts/slip-dress-black.png", "tie shirt dress"],
  ["/cutouts/blouse-sheer-black.png", "sheer blouse and wide trouser"],
  ["/cutouts/gown-black-back.png", "column gown"],
  ["/cutouts/tee-skirt-black.png", "cowl tee and bias skirt"]
];

export function Catalogue() {
  return (
    <main className="mx-auto w-full max-w-[1292px] px-s20 pt-s46 md:px-s46">
      <header>
        <div className="grid items-end gap-x-s46 gap-y-s20 lg:grid-cols-12">
          <h1 className="text-title text-balance text-ink md:text-numeral-lg lg:col-span-7">
            the garderobe template set
          </h1>
          <p className="text-body text-slate lg:col-span-5">
            Everything a screen or a modal is made from. Take the template that fits, fill its slots with these
            primitives, and write no new styles. Every person, price and place on this page is invented example content.
          </p>
        </div>
        <div className="mt-s46 border-t border-ink" aria-hidden="true">
          <div className="grid grid-cols-3 gap-s20 md:grid-cols-6 md:gap-s32">
            {RAIL.map(([src, name], index) => (
              <div key={name} className={index > 2 ? "hidden md:block" : ""}>
                <div className="mx-auto h-s14 w-px bg-ink" />
                <CutoutTile src={src} alt="" lifted priority className="[&_img]:object-top" sizes="190px" />
              </div>
            ))}
          </div>
        </div>
      </header>

      <div className="grid gap-x-s46 pt-s64 lg:grid-cols-[168px_minmax(0,1fr)]">
        <nav aria-label="catalogue" className="pb-s46 lg:pb-0">
          <ul className="flex flex-wrap gap-x-s32 gap-y-s20 lg:sticky lg:top-s20 lg:max-h-[calc(100dvh-40px)] lg:flex-col lg:flex-nowrap lg:gap-y-s14 lg:overflow-y-auto">
            {INDEX.map(([title, entries]) => (
              <li key={title}>
                <p className="text-body text-ink">{title}</p>
                <ul>
                  {entries.map(([id, name]) => (
                    <li key={id}>
                      <a href={`#${id}`} className="inline-flex min-h-6 min-w-6 items-center text-meta text-ink-meta hover:text-oxblood">
                        {name}
                      </a>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0">
          <Group title="foundations" first>
            <TokenSheet />
          </Group>
          <Group title="actions">
            <Actions />
          </Group>
          <Group title="forms">
            <Forms />
          </Group>
          <Group title="modals">
            <Modals />
          </Group>
          <Group title="content">
            <Content />
          </Group>
          <Group title="resale">
            <Resale />
          </Group>
          <Group title="states">
            <States />
          </Group>
        </div>
      </div>

      <Group title="templates">
        <p className="max-w-xl pb-s32 text-body text-slate">
          Each template is a page with named slots. It owns the width, the gutters and what happens on a phone, so a
          screen only decides what goes in each slot.
        </p>
        <TemplateExamples />
      </Group>
    </main>
  );
}

function Group({ title, first = false, children }: { title: string; first?: boolean; children: React.ReactNode }) {
  return (
    <section aria-label={title} className={first ? "" : "pt-s64"}>
      <h2 className="pb-s20 text-title text-ink md:text-display">{title}</h2>
      {children}
    </section>
  );
}

function Actions() {
  const [saving, setSaving] = useState(false);
  const [distance, setDistance] = useState("30");
  const [linen, setLinen] = useState(true);
  const [alerts, setAlerts] = useState(true);

  return (
    <>
      <Specimen
        id="pill-button"
        name="PillButton, PillLink, TextLink"
        use="One primary button per screen. PillLink is the same shape for a press that goes to another page. TextLink is the quiet third choice."
        props={[
          ["variant", '"primary" | "neutral" | "secondary" | "on-blush"', "Primary by default."],
          ["size", '"regular" | "compact"', "52px, or 44px in modals, cards and toolbars."],
          ["fullWidth", "boolean", "True by default."],
          ["pending", "boolean", "Keeps the width and focus, and ignores presses."],
          ["pendingLabel", "string", "What it says while pending. Three dots show without it."],
          ["href", "string", "PillLink only."]
        ]}
      >
        <State name="variants">
          <div className="flex flex-wrap gap-s8">
            <PillButton fullWidth={false}>list it locally</PillButton>
            <PillButton fullWidth={false} variant="secondary">keep it</PillButton>
            <PillButton fullWidth={false} variant="neutral">log a wear</PillButton>
            <PillButton fullWidth={false} variant="on-blush">see the look</PillButton>
            <TextLink className="px-s14">skip for now</TextLink>
          </div>
        </State>
        <State name="compact, as a link, and disabled">
          <div className="flex flex-wrap gap-s8">
            <PillButton size="compact" fullWidth={false}>accept</PillButton>
            <PillLink size="compact" fullWidth={false} variant="secondary" href="#pill-button">view listing</PillLink>
            <PillButton size="compact" fullWidth={false} disabled>save</PillButton>
          </div>
        </State>
        <State name="pending. Press the first one, and it stays the same width">
          <div className="flex flex-wrap gap-s8">
            <PillButton
              fullWidth={false}
              pending={saving}
              pendingLabel="signing in"
              onClick={() => {
                setSaving(true);
                window.setTimeout(() => setSaving(false), 2000);
              }}
            >
              sign in
            </PillButton>
            <PillButton fullWidth={false} variant="secondary" pending pendingLabel="saving">save changes</PillButton>
            <PillButton fullWidth={false} variant="secondary" pending>save changes</PillButton>
          </div>
        </State>
      </Specimen>

      <Specimen
        id="chip"
        name="Chip"
        use="A filter or a small choice that can be pressed. A fact that cannot be pressed is a Tag."
        props={[
          ["variant", '"available" | "selected" | "applied" | "add" | "good-news"'],
          ["pressed", "boolean", "For a chip that turns on and off. It sets the look and the spoken state."],
          ["href", "string", "Renders a link, for a filter held in the page address."]
        ]}
      >
        <div className="flex flex-wrap gap-s8">
          <Chip type="button" pressed={linen} onClick={() => setLinen(!linen)}>linen</Chip>
          <Chip type="button">wool</Chip>
          <Chip type="button" variant="applied" aria-label="remove size 10">size 10 ×</Chip>
          <Chip type="button" variant="add">+ colour</Chip>
          <Chip type="button" variant="good-news">finishes a look</Chip>
          <Chip type="button" disabled>silk</Chip>
        </div>
      </Specimen>

      <Specimen
        id="segmented-chips"
        name="SegmentedChips"
        use="One answer from two to five short words. It is a real radio group, so arrow keys move between the choices."
        props={[
          ["legend", "string"],
          ["hideLegend", "boolean", "The legend is still spoken."],
          ["options", "{ value, label, disabled? }[]"],
          ["value", "string"],
          ["onChange", "(value) => void"]
        ]}
      >
        <SegmentedChips
          legend="distance"
          value={distance}
          onChange={setDistance}
          options={[
            { value: "5", label: "5 km" },
            { value: "15", label: "15 km" },
            { value: "30", label: "30 km" },
            { value: "100", label: "100 km" }
          ]}
        />
      </Specimen>

      <Specimen
        id="toggle"
        name="Toggle"
        use="A setting that takes effect at once. In a form with a save button, use a RadioCard or a checkbox."
        props={[["checked", "boolean"], ["onChange", "(checked) => void"], ["label", "string", "Always pass it."], ["disabled", "boolean"]]}
      >
        <div className="flex items-center justify-between border-y border-line py-s14">
          <span className="text-item text-ink" aria-hidden="true">share how often I wore it</span>
          <Toggle checked={alerts} onChange={setAlerts} label="share how often I wore it" />
        </div>
      </Specimen>
    </>
  );
}

function Forms() {
  const [condition, setCondition] = useState("like new");
  return (
    <>
      <Specimen
        id="field"
        name="Field, TextArea, Select"
        use="The label always shows. The hint helps before typing, and the error says what is wrong and how to fix it."
        props={[
          ["label", "string"],
          ["hint", "string"],
          ["error", "string | null", "Announced, and tied to the control."],
          ["optional", "boolean", "Marks the exception. Required fields carry no mark."],
          ["options, placeholder", "SelectOption[], string", "Select only."],
          ["...rest", "the native attributes", "name, value, onChange, required, autoComplete and so on."]
        ]}
      >
        <div className="grid gap-s32 sm:grid-cols-2">
          <Field label="name this piece" placeholder="bias midi skirt" hint="Say what it is before the brand." />
          <Field label="email" type="email" autoComplete="off" defaultValue="maya@example" error="This address is missing its ending, such as .com or .au." />
          <Select
            label="condition"
            placeholder="choose one"
            options={["new with tags", "like new", "good", "worn"].map((value) => ({ value, label: value }))}
          />
          <Field label="brand" optional disabled defaultValue="unbranded" />
          <TextArea className="sm:col-span-2" label="description" optional rows={3} hint="Mention marks, repairs and how it fits." />
        </div>
      </Specimen>

      <Specimen
        id="money-field"
        name="MoneyField"
        use="An amount in Australian dollars. Empty means no price, which is never the same as A$0."
        props={[
          ["name", "string", "The form receives whole cents, so A$45.50 arrives as 4550."],
          ["defaultValueCents", "number | null"],
          ["onChangeCents", "(cents: number | null) => void"],
          ["label, hint, error, optional", "as Field"]
        ]}
      >
        <div className="grid gap-s32 sm:grid-cols-2">
          <MoneyField label="your ask" defaultValueCents={9500} hint="You can change this at any time." />
          <MoneyField label="what you paid" optional error="Enter an amount in dollars, such as 45 or 45.50." />
        </div>
      </Specimen>

      <Specimen
        id="radio-card"
        name="RadioCard, RadioCardGroup"
        use="Two to four choices that each need a line of explanation."
        props={[
          ["legend", "string", "On the group. The question being answered."],
          ["hint, error", "string", "On the group."],
          ["name, value, label", "string"],
          ["description", "string"],
          ["checked, onChange", "boolean, (value) => void", "Or defaultChecked in a plain form."]
        ]}
      >
        <RadioCardGroup legend="what condition is it in?">
          {[
            ["new with tags", "Never worn, with the tags still on."],
            ["like new", "Worn a few times, with nothing to point out."],
            ["good", "Worn often, with light wear that a photo shows."]
          ].map(([value, description]) => (
            <RadioCard key={value} name="example-condition" value={value} label={value} description={description} checked={condition === value} onChange={setCondition} />
          ))}
        </RadioCardGroup>
      </Specimen>
    </>
  );
}

function Modals() {
  const [open, setOpen] = useState<"dialog" | "permission" | "sheet" | "panel" | null>(null);
  const close = () => setOpen(null);
  const opener = (which: NonNullable<typeof open>, label: string) => (
    <PillButton type="button" size="compact" variant="secondary" fullWidth={false} aria-haspopup="dialog" onClick={() => setOpen(which)}>
      {label}
    </PillButton>
  );

  return (
    <>
      <Specimen
        id="dialog"
        name="Dialog"
        use="Asks one question with at most two answers. The title is the question, and the line under it says what changes. If it needs two answers, use a sheet."
        props={[
          ["open, onClose", "boolean, () => void", "Escape and the scrim call onClose."],
          ["title, description", "string"],
          ["confirmLabel", "string", "The verb, never yes or ok."],
          ["onConfirm or confirmHref", "() => void or string", "One of the two."],
          ["confirmPending, confirmPendingLabel", "boolean, string"],
          ["confirmDisabled, hideCancel, dismissible", "boolean"],
          ["cancelLabel, onCancel", "string, () => void"],
          ["icon, children", "ReactNode"]
        ]}
      >
        <div className="flex flex-wrap gap-s8">
          {opener("dialog", "open a question")}
          {opener("permission", "open a permission")}
        </div>
      </Specimen>

      <Specimen
        id="bottom-sheet"
        name="BottomSheet, SheetAction"
        use="Edits one object, or lists a few actions on it. The likely action goes first, and a destructive one goes last."
        props={[
          ["open, onClose", "boolean, () => void"],
          ["title, description", "string"],
          ["children", "ReactNode"],
          ["destructive, last", "boolean", "On SheetAction."],
          ["as", '"button" | "span"', "On SheetAction. Use span inside your own submit button."]
        ]}
      >
        {opener("sheet", "open a sheet")}
      </Specimen>

      <Specimen
        id="side-panel"
        name="SidePanel"
        use="A form or detail that needs room while the page stays in view. It is 452px wide on the right, and becomes a sheet below 768px."
        props={[
          ["open, onClose", "boolean, () => void"],
          ["title, description", "string"],
          ["footer", "ReactNode", "Buttons that stay in view."],
          ["children", "ReactNode"]
        ]}
      >
        {opener("panel", "open a side panel")}
      </Specimen>

      <Specimen
        id="toast"
        name="PillToast"
        use="Reports a result, with one action at most. In the app, call showAppToast rather than placing this by hand."
        props={[["message", "string"], ["actionLabel, onAction", "string, () => void"], ["icon", "ReactNode"]]}
      >
        <div className="max-w-md">
          <PillToast message="The skirt has left your wardrobe." actionLabel="undo" />
        </div>
      </Specimen>

      <Dialog
        open={open === "dialog"}
        onClose={close}
        title="take down the bias skirt?"
        description="Maya and one other person are asking about it. Their threads will close."
        cancelLabel="keep it up"
        confirmLabel="take it down"
        onConfirm={close}
      />
      <Dialog
        open={open === "permission"}
        onClose={close}
        icon={<Camera size={18} strokeWidth={1.5} aria-hidden="true" />}
        title="use the camera?"
        description="Garderobe cuts each piece out of the photo. You can choose photos you already have instead."
        cancelLabel="choose photos"
        confirmLabel="use camera"
        onConfirm={close}
      />
      <BottomSheet open={open === "sheet"} onClose={close} title="this handover" description="Saturday 9 January at 6:30 pm, outside the library.">
        <SheetAction onClick={close}>change the time</SheetAction>
        <SheetAction onClick={close}>change the place</SheetAction>
        <SheetAction destructive last onClick={close}>cancel the handover</SheetAction>
      </BottomSheet>
      <SidePanel
        open={open === "panel"}
        onClose={close}
        title="what did it cost?"
        description="A price lets us work out the cost per wear. You can skip this."
        footer={
          <>
            <PillButton type="button" size="compact" variant="secondary" onClick={close}>skip</PillButton>
            <PillButton type="button" size="compact" onClick={close}>save the price</PillButton>
          </>
        }
      >
        <div className="flex flex-col gap-s32 pt-s14">
          <MoneyField label="what you paid" defaultValueCents={18000} />
          <Field label="where it came from" optional placeholder="a shop, a market, a gift" />
          <Field label="when you bought it" optional type="month" />
        </div>
      </SidePanel>
    </>
  );
}

function Content() {
  const [category, setCategory] = useState("all");
  return (
    <>
      <Specimen
        id="cutout-tile"
        name="CutoutTile"
        use="A garment on paper, flush to the bottom edge. Lift one piece per page, and leave the rest in their tiles."
        props={[
          ["src, alt", "string | null, string", "No src shows the striped placeholder."],
          ["centre", "boolean", "For shoes and bags."],
          ["lifted", "boolean", "No tile, with a soft shadow."],
          ["dimmed", "boolean", "Reserved, sold or unavailable."],
          ["children", "ReactNode", "A Tag."],
          ["sizes, priority, className", "string, boolean, string"]
        ]}
      >
        <div className="grid grid-cols-3 gap-s14 sm:grid-cols-5">
          <State name="tile"><CutoutTile src="/cutouts/piece-bias-skirt.png" alt="black bias midi skirt" /></State>
          <State name="centre"><CutoutTile centre src="/cutouts/piece-black-heels.png" alt="black leather heels" /></State>
          <State name="dimmed"><CutoutTile dimmed src="/cutouts/piece-sheer-blouse.png" alt="sheer black blouse"><Tag tone="highlight">reserved</Tag></CutoutTile></State>
          <State name="no photo"><CutoutTile src={null} alt="ecru blazer" /></State>
          <State name="lifted"><CutoutTile lifted src="/cutouts/dress-red-floral.png" alt="red floral dress" /></State>
        </div>
      </Specimen>

      <Specimen
        id="tag"
        name="Tag"
        use="A short fact. A dashed tag is a guess that needs checking, and sage is only for a good result."
        props={[["tone", '"neutral" | "highlight" | "strong" | "positive" | "attention" | "question"']]}
      >
        <div className="flex flex-wrap gap-s8">
          <Tag>size 10</Tag>
          <Tag tone="highlight">reserved</Tag>
          <Tag tone="strong">in the wash</Tag>
          <Tag tone="positive">handed over</Tag>
          <Tag tone="attention">needs 2 photos</Tag>
          <Tag tone="question">chiffon?</Tag>
        </div>
      </Specimen>

      <Specimen
        id="row"
        name="HairlineListRow"
        use="The standard list. Rows and rules do the work that cards would do elsewhere."
        props={[
          ["leading, title, meta, trailing", "ReactNode"],
          ["href", "string", "Makes the whole row one link."],
          ["last", "boolean", "Drops the rule."],
          ["children", "ReactNode", "Free content, when the slots do not fit."]
        ]}
      >
        <HairlineListRow href="#row" leading={<CutoutTile src="/cutouts/piece-wide-trouser.png" alt="" />} title="wide trouser" meta="worn 17 times" trailing="A$13 per wear" />
        <HairlineListRow href="#row" leading={<CutoutTile src="/cutouts/shirt-dress-black.png" alt="" />} title="satin slip" meta="worn once" trailing="A$310 per wear" />
        <HairlineListRow last leading={<CutoutTile src={null} alt="" />} title="ecru blazer" meta="no photo yet" trailing={<Tag tone="question">linen?</Tag>} />
      </Specimen>

      <Specimen
        id="stat"
        name="StatBlock, StatGroup"
        use="Numerals carry the page. Use one large figure, or a group of two to four. Oxblood marks only the figure that needs acting on."
        props={[
          ["value, label", "string", "They read as one phrase, such as 41 times worn."],
          ["note", "string"],
          ["size", '"sm" | "md" | "lg"', "26, 40 or 64px."],
          ["tone", '"ink" | "attention" | "positive"']
        ]}
      >
        <State name="one figure"><StatBlock size="lg" value="41" label="times worn" note="Last worn on 28 August." /></State>
        <State name="a group">
          <StatGroup>
            <StatBlock value="A$740" label="listed now" />
            <StatBlock value="A$310" label="sold" tone="positive" />
            <StatBlock value="18" label="not worn this year" tone="attention" />
          </StatGroup>
        </State>
      </Specimen>

      <Specimen
        id="page-header"
        name="PageHeader, BackLink"
        use="The top of every page. The summary gives facts, not a slogan."
        props={[
          ["title", "string"],
          ["summary", "ReactNode"],
          ["back", "{ href, label }"],
          ["actions", "ReactNode"],
          ["as", '"h1" | "h2" | "h3"']
        ]}
      >
        <PageHeader
          as="h3"
          back={{ href: "#page-header", label: "wardrobe" }}
          title="let go"
          summary="18 pieces you have not worn in a year."
          actions={<PillButton size="compact" fullWidth={false}>choose some</PillButton>}
        />
      </Specimen>

      <Specimen
        id="filter-bar"
        name="FilterBar"
        use="Chips between two hairlines, with the number of results at the end."
        props={[["label", "string"], ["children", "ReactNode"], ["result", "string", "Announced when it changes."], ["reset", "ReactNode"]]}
      >
        <FilterBar
          label="filter the wardrobe"
          result={category === "all" ? "showing 142" : "showing 24"}
          reset={category === "all" ? undefined : <Chip type="button" variant="add" onClick={() => setCategory("all")}>clear</Chip>}
        >
          <SegmentedChips
            legend="category"
            hideLegend
            value={category}
            onChange={setCategory}
            options={["all", "dresses", "knitwear", "shoes"].map((value) => ({ value, label: value }))}
          />
        </FilterBar>
      </Specimen>
    </>
  );
}

function Resale() {
  return (
    <>
      <Specimen
        id="listing-card"
        name="ListingCard"
        use="A piece for sale nearby. The whole card is one link. Distance is between suburbs, so it always says about."
        props={[
          ["href, title, askCents", "string, string, number"],
          ["photoUrl, photoAlt", "string | null, string"],
          ["suburb, distanceKm", "string, number | null"],
          ["size, condition", "string | null"],
          ["wearCount", "number | null", "Null when the seller has not shared it."],
          ["status", '"live" | "reserved" | "sold"'],
          ["centrePhoto, priority, as", "boolean, boolean, heading level"]
        ]}
      >
        <CardGrid columns={3}>
          {[EXAMPLE_PIECES[0], EXAMPLE_PIECES[2], EXAMPLE_PIECES[6]].map((piece) => (
            <ListingCard key={piece.title} as="h4" href="#listing-card" {...piece} />
          ))}
        </CardGrid>
      </Specimen>

      <Specimen
        id="price-guide"
        name="PriceGuide"
        use="What similar pieces go for. It always says how many prices it rests on and whether they are sales, and it shows no range without enough of them."
        props={[
          ["guide", "PriceGuideData", "The response from /v1/price-guide, unchanged."],
          ["askCents", "number | null", "Marks the ask on the track."],
          ["audience", '"seller" | "buyer"', "A buyer never sees what the seller paid."],
          ["pending", "boolean", "Fades the figures while new ones load."],
          ["as", "heading level"]
        ]}
      >
        <State name="sold prices, seen by the seller"><PriceGuide as="h4" audience="seller" askCents={9500} guide={EXAMPLE_GUIDES.sold} /></State>
        <State name="asking prices, seen by a buyer"><PriceGuide as="h4" audience="buyer" askCents={11500} guide={EXAMPLE_GUIDES.asking} /></State>
        <State name="not enough to go on"><PriceGuide as="h4" audience="seller" askCents={9500} guide={EXAMPLE_GUIDES.insufficient} /></State>
      </Specimen>

      <Specimen
        id="message"
        name="MessageBubble"
        use="One message. Mine sits right on ink, and theirs sits left on white."
        props={[
          ["from", '"me" | "them" | "system"'],
          ["senderName", "string", "Spoken, not shown."],
          ["sentAt", "string", "Already formatted."],
          ["status, onRetry", '"sent" | "sending" | "failed", () => void']
        ]}
      >
        <div className="flex flex-col gap-s14">
          <MessageBubble from="system">thursday</MessageBubble>
          <MessageBubble from="them" senderName="maya" sentAt="6:04 pm">Is it still available? I could come by on Saturday.</MessageBubble>
          <MessageBubble from="me" sentAt="6:11 pm">It is. I am around after six, and the library works well.</MessageBubble>
          <MessageBubble from="me" status="sending">Cash or PayID, whichever suits you.</MessageBubble>
          <MessageBubble from="me" status="failed" onRetry={() => {}}>See you then.</MessageBubble>
        </div>
      </Specimen>

      <Specimen
        id="offer"
        name="OfferCard"
        use="An offer inside a thread, with the decision beside it. It shows a button only for each handler you pass."
        props={[
          ["amountCents, askCents", "number"],
          ["direction", '"sent" | "received"'],
          ["counterpartName", "string"],
          ["state", '"pending" | "accepted" | "declined" | "withdrawn"'],
          ["note, error", "string | null"],
          ["onAccept, onCounter, onDecline, onWithdraw", "() => void"],
          ["pendingAction", '"accept" | "counter" | "decline" | "withdraw" | null']
        ]}
      >
        <State name="received"><OfferCard amountCents={8000} askCents={9500} direction="received" counterpartName="maya" state="pending" note="I could collect it this weekend." onAccept={() => {}} onCounter={() => {}} onDecline={() => {}} /></State>
        <State name="sent"><OfferCard amountCents={8000} askCents={9500} direction="sent" counterpartName="esther" state="pending" onWithdraw={() => {}} /></State>
        <State name="declined"><OfferCard amountCents={5000} askCents={9500} direction="received" counterpartName="jules" state="declined" /></State>
      </Specimen>

      <Specimen
        id="handover"
        name="HandoverCard"
        use="Where and when two people meet, and what each does next. The time is always shown in the time zone of the meeting."
        props={[
          ["placeName, placeSuburb, placeNote", "string"],
          ["at, timeZone", "ISO string, string", "Adelaide by default."],
          ["state", '"proposed" | "agreed" | "completed" | "missed" | "cancelled"'],
          ["proposedByMe, confirmedByMe, confirmedByThem", "boolean"],
          ["alreadyReserved", "boolean", "The piece is already held for this buyer."],
          ["suggestedChange", "boolean", "A different time for a plan that both have agreed. Place it under the plan that stands."],
          ["quiet", "boolean", "No primary button, because something else needs an answer first."],
          ["counterpartName, priceCents", "string, number | null"],
          ["onAgree, onDecline, onCancel, onChangeTime, onConfirm, onNoShow", "() => void", "Pass onNoShow only after the meeting time."],
          ["pendingAction, error", "action | null, string | null"]
        ]}
      >
        <State name="proposed to me"><HandoverCard placeName="outside the library" placeSuburb="norwood" placeNote="by the front steps" at={EXAMPLE_MEETING} state="proposed" proposedByMe={false} counterpartName="maya" priceCents={8000} onAgree={() => {}} onChangeTime={() => {}} onDecline={() => {}} /></State>
        <State name="agreed"><HandoverCard placeName="outside the library" placeSuburb="norwood" at={EXAMPLE_MEETING} state="agreed" proposedByMe counterpartName="maya" priceCents={8000} onConfirm={() => {}} onNoShow={() => {}} onCancel={() => {}} /></State>
        <State name="suggested change"><HandoverCard placeName="the parade" placeSuburb="norwood" at={EXAMPLE_MEETING} state="proposed" suggestedChange proposedByMe={false} counterpartName="maya" priceCents={8000} onAgree={() => {}} onChangeTime={() => {}} onDecline={() => {}} /></State>
        <State name="completed"><HandoverCard placeName="outside the library" placeSuburb="norwood" at={EXAMPLE_MEETING} state="completed" proposedByMe counterpartName="maya" priceCents={8000} /></State>
      </Specimen>

      <Specimen
        id="id-checked"
        name="IdCheckedBadge"
        use="Beside the name of a person who chose to have their ID checked. A press explains what that means. It is a button, so never put it inside a link. Someone without a check gets nothing at all, because the check is optional."
        props={[["checkedOn", "string | null", "id_checked_on, unchanged. Null shows nothing."], ["mode", '"test" | "live" | null', "id_check_mode, unchanged."], ["className", "string"]]}
      >
        <State name="checked">
          <p className="flex items-center gap-s8 text-item text-ink">maya <IdCheckedBadge checkedOn="2026-12-23" mode="live" /></p>
        </State>
        <State name="checked in test mode">
          <p className="flex items-center gap-s8 text-item text-ink">sam <IdCheckedBadge checkedOn="2026-12-23" mode="test" /></p>
        </State>
        <State name="not checked"><p className="text-item text-ink">jules <IdCheckedBadge checkedOn={null} mode={null} /></p></State>
      </Specimen>
    </>
  );
}

function States() {
  return (
    <>
      <Specimen
        id="empty"
        name="EmptyState"
        use="A list with nothing in it. It names the next step, so it is never a dead end."
        props={[["title", "string"], ["description, action, picture", "ReactNode"], ["as", "heading level"]]}
      >
        <EmptyState
          as="h4"
          title="nothing listed yet"
          description="Choose a piece you no longer wear, and people nearby will see it here."
          action={<PillLink href="#empty" fullWidth={false}>choose a piece</PillLink>}
        />
      </Specimen>
      <Specimen
        id="error"
        name="ErrorState"
        use="A page or section that did not load. It says what is safe and what to do, and it never shows a raw error."
        props={[
          ["title, retryLabel", "string"],
          ["description, action", "ReactNode"],
          ["onRetry, retryPending", "() => void, boolean"],
          ["reference", "string", "The error digest."],
          ["as", "heading level"]
        ]}
      >
        <ErrorState as="h4" onRetry={() => {}} reference="example-4821" />
      </Specimen>
      <Specimen
        id="signed-out"
        name="SignedOutState"
        use="In place of a page that needs an account. Signing in returns the person to the page they asked for."
        props={[["next", "string", "The path to come back to."], ["title, description", "string, ReactNode"], ["as", "heading level"]]}
      >
        <SignedOutState as="h4" next="/wardrobe" />
      </Specimen>
    </>
  );
}


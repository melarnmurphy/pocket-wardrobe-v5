"use client";

import { useState } from "react";
import {
  BackLink,
  CutoutTile,
  Field,
  FilterBar,
  HairlineListRow,
  HandoverCard,
  ListingCard,
  MessageBubble,
  MoneyField,
  PageHeader,
  PillButton,
  PriceGuide,
  SegmentedChips,
  Select,
  StatBlock,
  StatGroup,
  Tag,
  TextArea
} from "@/components/garderobe";
import {
  AuthPage,
  CardGrid,
  DetailPage,
  FormPage,
  ListPage,
  MapListPage,
  PageSection,
  SplitView
} from "@/components/garderobe/templates";
import { EXAMPLE_GUIDES, EXAMPLE_MEETING, EXAMPLE_PIECES } from "./example-content";
import { TemplateStage } from "./specimen";

const stay = (event: React.FormEvent) => event.preventDefault();

function DistanceFilter({ label }: { label: string }) {
  const [distance, setDistance] = useState("15");
  return (
    <FilterBar label={label} result="showing 6">
      <SegmentedChips
        legend="distance"
        hideLegend
        value={distance}
        onChange={setDistance}
        options={["5", "15", "30"].map((value) => ({ value, label: `${value} km` }))}
      />
    </FilterBar>
  );
}

export function TemplateExamples() {
  const live = EXAMPLE_PIECES.filter((piece) => !piece.status);

  return (
    <>
      <TemplateStage
        id="list-page"
        name="ListPage"
        use="A collection to look through: the wardrobe, the wishlist, my listings."
        slots={[
          ["header", "ReactNode", "PageHeader."],
          ["filters", "ReactNode", "FilterBar."],
          ["notice", "ReactNode", "One line above the list."],
          ["children", "ReactNode", "CardGrid, HairlineListRows, EmptyState or ErrorState."],
          ["footer", "ReactNode", "A show more button."],
          ["as", '"main" | "div"', "Main for a real page."]
        ]}
      >
        <ListPage
          as="div"
          header={
            <PageHeader
              as="h4"
              title="my listings"
              summary="6 live, 1 reserved and 1 sold this month."
              actions={<PillButton size="compact" fullWidth={false}>list a piece</PillButton>}
            />
          }
          filters={<StatusFilter />}
          footer={<PillButton size="compact" variant="secondary" fullWidth={false}>show more</PillButton>}
        >
          <CardGrid>
            {EXAMPLE_PIECES.map((piece) => (
              <ListingCard key={piece.title} as="h4" href="#list-page" {...piece} />
            ))}
          </CardGrid>
        </ListPage>
      </TemplateStage>

      <TemplateStage
        id="detail-page"
        name="DetailPage"
        use="One thing in full: a piece, a look, a listing. The garment leads and the facts follow."
        slots={[
          ["back", "ReactNode", "BackLink."],
          ["media", "ReactNode", "One lifted CutoutTile, or a set of photos."],
          ["summary", "ReactNode", "Name, price, facts. Holds the h1."],
          ["actions", "ReactNode", "Stay on screen on a phone."],
          ["children", "ReactNode", "PageSections, full width."],
          ["as", '"main" | "div"']
        ]}
      >
        <DetailPage
          as="div"
          back={<BackLink href="#detail-page" label="nearby" />}
          media={
            <div className="mx-auto max-w-[460px]">
              <CutoutTile lifted src="/cutouts/gown-black-front.png" alt="black column gown, seen from the front" sizes="460px" />
            </div>
          }
          summary={
            <>
              <div>
                <h4 className="text-title text-ink md:text-display">column gown</h4>
                <p className="pt-s14 text-numeral-md text-ink">A$220</p>
              </div>
              <div className="flex flex-wrap gap-s8">
                <Tag>size 10</Tag>
                <Tag>crepe</Tag>
                <Tag>like new</Tag>
              </div>
              <p className="text-body text-slate-dark">
                Bought for a wedding and worn twice. The hem is clean and nothing is pulled. It sits long on 168 cm.
              </p>
              <HairlineListRow
                className="border-t"
                title="esther, norwood"
                meta="about 1 km away · 14 handovers · joined 2024"
              />
            </>
          }
          actions={
            <>
              <PillButton size="compact" variant="secondary">make an offer</PillButton>
              <PillButton size="compact">message esther</PillButton>
            </>
          }
        >
          <PageSection as="h4" title="how it has been worn">
            <StatGroup>
              <StatBlock value="2" label="times worn" />
              <StatBlock value="3" label="years owned" />
              <StatBlock value="May" label="last worn, in 2024" />
            </StatGroup>
          </PageSection>
        </DetailPage>
      </TemplateStage>

      <TemplateStage
        id="split-view"
        flush
        name="SplitView"
        use="A list with the open item beside it: threads and handovers. A phone shows one side at a time."
        slots={[
          ["listHeader, list", "ReactNode"],
          ["detailHeader, detail", "ReactNode"],
          ["detailLabel", "string", "Names the scrolling region."],
          ["composer", "ReactNode", "Stays under the detail."],
          ["active", '"list" | "detail"', "The side a phone shows."],
          ["height", "string", "The window by default."]
        ]}
      >
        <SplitView
          as="div"
          height="720px"
          active="detail"
          listHeader={
            <>
              <h4 className="text-section text-ink">handovers</h4>
              <p className="pt-s4 text-meta text-ink-meta">1 waiting on you</p>
            </>
          }
          list={
            <>
              <HairlineListRow className="bg-paper px-s20" href="#split-view" leading={<CutoutTile src="/cutouts/piece-bias-skirt.png" alt="" />} title="maya, unley" meta="Saturday suits me. I will bring cash." />
              <HairlineListRow className="px-s20" href="#split-view" leading={<CutoutTile src="/cutouts/gown-black-front.png" alt="" />} title="priya, glenelg" meta="Offered A$185 for the gown." />
              <HairlineListRow className="px-s20" href="#split-view" leading={<CutoutTile centre src="/cutouts/piece-black-heels.png" alt="" />} title="jules, prospect" meta="Thank you, they fit perfectly." />
            </>
          }
          detailLabel="messages with maya"
          detailHeader={
            <HairlineListRow last className="py-0" leading={<CutoutTile src="/cutouts/piece-bias-skirt.png" alt="" />} title="bias midi skirt" meta="A$95, with maya in unley" trailing={<Tag tone="highlight">reserved</Tag>} />
          }
          detail={
            <div className="flex flex-col gap-s14">
              <MessageBubble from="system">thursday</MessageBubble>
              <MessageBubble from="them" senderName="maya" sentAt="6:04 pm">Is it still available? I could come by on Saturday.</MessageBubble>
              <MessageBubble from="me" sentAt="6:11 pm">It is. I am around after six, and the library works well.</MessageBubble>
              <HandoverCard placeName="outside the library" placeSuburb="norwood" at={EXAMPLE_MEETING} state="proposed" proposedByMe={false} counterpartName="maya" priceCents={9500} onAgree={() => {}} onDecline={() => {}} />
            </div>
          }
          composer={
            <form className="flex items-end gap-s8" onSubmit={stay}>
              <Field className="flex-1" label="message" autoComplete="off" />
              <PillButton type="submit" size="compact" fullWidth={false}>send</PillButton>
            </form>
          }
        />
      </TemplateStage>

      <TemplateStage
        id="map-list-page"
        name="MapListPage"
        use="Pieces near a place. The list holds everything the map does, so the map is never the only way in."
        slots={[
          ["header, filters", "ReactNode"],
          ["map", "ReactNode", "Fills its box. No map library is included. On a phone it waits behind a list or map switch."],
          ["mapLabel", "string", "Names the map."],
          ["mapNote", "ReactNode", "What the marks mean and how precise they are."],
          ["children", "ReactNode", "The same results, in full."],
          ["listId", "string", "Where the skip link lands."]
        ]}
      >
        <MapListPage
          as="div"
          header={<PageHeader as="h4" title="nearby" summary="6 pieces within 15 km of norwood." />}
          filters={(viewSwitch) => (
            <>
              <DistanceFilter label="filter nearby pieces" />
              <div className="pt-s14">{viewSwitch}</div>
            </>
          )}
          map={
            <div className="flex h-full items-center justify-center p-s20 text-center text-body text-slate">
              The map goes here.
            </div>
          }
          mapLabel="map of pieces by suburb"
          mapNote="Each mark is the middle of a suburb, never a person's address."
        >
          <CardGrid columns={3}>
            {live.map((piece) => (
              <ListingCard key={piece.title} as="h4" href="#map-list-page" {...piece} />
            ))}
          </CardGrid>
        </MapListPage>
      </TemplateStage>

      <TemplateStage
        id="form-page"
        name="FormPage"
        use="One task with a form. It narrows to a reading width when there is nothing beside the fields."
        slots={[
          ["header", "ReactNode"],
          ["children", "ReactNode", "The fields."],
          ["actions", "ReactNode", "One primary PillButton with pending."],
          ["error", "string | null", "What went wrong with the whole form."],
          ["aside", "ReactNode", "PriceGuide, or the piece being listed."],
          ["form", "form attributes", "action, onSubmit, noValidate."]
        ]}
      >
        <FormPage
          as="div"
          form={{ onSubmit: stay }}
          header={
            <PageHeader as="h4" back={{ href: "#form-page", label: "bias midi skirt" }} title="list it locally" summary="It stays in your wardrobe until it is handed over." />
          }
          aside={
            <>
              <div className="w-32"><CutoutTile src="/cutouts/piece-bias-skirt.png" alt="black bias midi skirt" /></div>
              <PriceGuide as="h4" audience="seller" askCents={9500} guide={EXAMPLE_GUIDES.sold} />
            </>
          }
          actions={
            <>
              <PillButton type="submit" fullWidth={false} pending={false} pendingLabel="putting it up">put it up</PillButton>
              <PillButton type="button" variant="secondary" fullWidth={false}>save as a draft</PillButton>
            </>
          }
        >
          <MoneyField label="your ask" defaultValueCents={9500} />
          <Select label="condition" defaultValue="like new" options={["new with tags", "like new", "good", "worn"].map((value) => ({ value, label: value }))} />
          <Field label="size" defaultValue="10" />
          <TextArea label="description" optional hint="Mention marks, repairs and how it fits." />
        </FormPage>
      </TemplateStage>

      <TemplateStage
        id="auth-page"
        flush
        name="AuthPage"
        use="Signing in, starting a wardrobe or resetting a password. Only the button label changes while it works."
        slots={[
          ["title, description", "string, ReactNode"],
          ["cover", "ReactNode", "Left out on a phone."],
          ["children", "ReactNode", "The form."],
          ["alternate", "ReactNode", "The other way in."],
          ["legal", "ReactNode"],
          ["headingAs", "heading level"]
        ]}
      >
        <AuthPage
          as="div"
          headingAs="h4"
          title="sign in"
          description="Your wardrobe is where you left it."
          cover={
            <div className="absolute inset-0 flex items-end justify-center">
              <CutoutTile lifted src="/cutouts/dress-red-floral.png" alt="" className="h-[88%]" sizes="500px" />
            </div>
          }
          alternate={<>No wardrobe yet? <a href="#auth-page" className="font-medium underline underline-offset-4">Start one</a>.</>}
          legal={<><a href="#auth-page" className="text-ink-meta">privacy</a><a href="#auth-page" className="text-ink-meta">terms</a></>}
        >
          <form className="flex flex-col gap-s20" onSubmit={stay}>
            <Field label="email" type="email" autoComplete="off" />
            <Field label="password" type="password" autoComplete="off" />
            <PillButton type="submit" pending={false} pendingLabel="signing in">sign in</PillButton>
          </form>
        </AuthPage>
      </TemplateStage>
    </>
  );
}

function StatusFilter() {
  const [status, setStatus] = useState("all");
  return (
    <FilterBar label="filter my listings" result="showing 8">
      <SegmentedChips
        legend="status"
        hideLegend
        value={status}
        onChange={setStatus}
        options={["all", "live", "reserved", "sold"].map((value) => ({ value, label: value }))}
      />
    </FilterBar>
  );
}

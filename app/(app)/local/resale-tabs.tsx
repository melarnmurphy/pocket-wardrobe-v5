import { SectionTabs, type SectionTab } from "@/components/section-tabs";

const RESALE_TABS: readonly SectionTab[] = [
  { label: "nearby", href: "/local/nearby" },
  { label: "messages", href: "/local/threads" },
  { label: "my listings", href: "/local/mine" }
];

/** Buying, talking and selling sit side by side, because one person does all three. */
export function ResaleTabs() {
  return (
    <div className="pb-s20">
      <SectionTabs label="resale sections" tabs={RESALE_TABS} />
    </div>
  );
}

import { ClosetTabs } from "@/components/closet-tabs";
import { PageFrame } from "@/components/garderobe/templates";

/** The wardrobe pages share one frame, so the page inside changes without moving sideways. */
export default function ClosetLayout({ children }: { children: React.ReactNode }) {
  return (
    <PageFrame>
      <ClosetTabs />
      {/* The tabs are absent on the first page, which then needs no space above it. */}
      <div className="not-first:pt-s32">{children}</div>
    </PageFrame>
  );
}

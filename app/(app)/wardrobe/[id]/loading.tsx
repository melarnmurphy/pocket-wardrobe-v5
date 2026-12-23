import { DetailPage, PageSection } from "@/components/garderobe/templates";

/** Still paper blocks in the places the piece will take, inside the same template as the page. */
export default function GarmentLoading() {
  return (
    <div aria-busy="true" data-skeleton="piece">
      <p role="status" className="sr-only">
        Loading
      </p>
      <div aria-hidden="true">
        <DetailPage
          as="div"
          back={
            <div className="mb-s8 flex h-8 items-center pointer-coarse:h-11">
              <Block className="h-3 w-24" />
            </div>
          }
          media={
            <>
              <Block className="aspect-[.78] max-h-[52svh] w-full md:max-h-[70vh] rounded-tile" />
              <div className="flex h-11 items-center">
                <Block className="h-3 w-32" />
              </div>
            </>
          }
          summary={
            <>
              <div>
                <Block className="h-11 w-3/4 md:h-14" />
                <Block className="mt-s14 h-3 w-1/2" />
              </div>
              <div className="flex gap-s46">
                <Block className="h-16 w-20" />
                <Block className="h-16 w-20" />
              </div>
              <div className="border-t border-line-section">
                {[0, 1, 2].map((row) => (
                  <div key={row} className="flex h-[50px] items-center justify-between border-b border-line">
                    <Block className="h-3 w-20" />
                    <Block className="h-3 w-16" />
                  </div>
                ))}
              </div>
            </>
          }
          actions={
            <>
              <Block className="h-11 flex-1 rounded-pill" />
              <Block className="h-11 flex-1 rounded-pill" />
            </>
          }
        >
          <PageSection title="where it is">
            <Block className="h-8 w-full max-w-reading" />
            <div className="flex h-[58px] items-end pb-s14">
              <Block className="h-3 w-40" />
            </div>
          </PageSection>
        </DetailPage>
      </div>
    </div>
  );
}

function Block({ className }: { className: string }) {
  return <div className={`bg-paper ${className.includes("rounded") ? "" : "rounded-tile"} ${className}`} />;
}

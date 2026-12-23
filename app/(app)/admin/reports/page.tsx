import type { Metadata } from "next";
import { Chip, EmptyState, FilterBar, PageHeader, PillLink } from "@/components/garderobe";
import { PageFrame } from "@/components/garderobe/templates";
import { describeLoadFailure } from "@/app/local/load-failure";
import { AuthorizationError, getRequiredAdminUser } from "@/lib/admin";
import { CASES_PER_PAGE, listReportCases } from "@/lib/domain/listing-reports/service";
import { NotAnAdmin } from "../not-an-admin";
import { ReportCaseItem } from "./report-case";

export const metadata: Metadata = { title: "Reports · Garderobe" };

type ReportsPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function addressOf(closed: boolean, page = 1): string {
  const query = new URLSearchParams();
  if (closed) query.set("show", "closed");
  if (page > 1) query.set("page", String(page));
  return query.size ? `/admin/reports?${query}` : "/admin/reports";
}

/** What people have reported, and what the team decided about it. */
export default async function AdminReportsPage({ searchParams }: ReportsPageProps) {
  const query = await searchParams;
  const closed = query.show === "closed";
  const page = /^[1-9]\d{0,3}$/.test(String(query.page)) ? Number(query.page) : 1;

  try {
    await getRequiredAdminUser();
    const { total, cases } = await listReportCases({ closed, page });
    const hasOlder = page * CASES_PER_PAGE < total;

    return (
      <PageFrame width="reading">
        <PageHeader
          title="reports"
          summary="Listings that people nearby have reported. Sellers are never told who reported them."
        />
        <div className="pt-s20 md:pt-s32">
          <FilterBar label="filter reports" result={`${total} ${closed ? "closed" : "open"}`}>
            <Chip href={addressOf(false)} pressed={!closed}>
              open
            </Chip>
            <Chip href={addressOf(true)} pressed={closed}>
              closed
            </Chip>
          </FilterBar>
        </div>

        {cases.length ? (
          <ul>
            {cases.map((item) => (
              <li key={item.newest_report_id} className="border-b border-line-section py-s32 last:border-b-0">
                <ReportCaseItem item={item} />
              </li>
            ))}
          </ul>
        ) : page > 1 ? (
          <EmptyState
            title="nothing on this page"
            description="The reports that were here have moved or been closed."
            action={
              <PillLink href={addressOf(closed)} fullWidth={false}>
                go to the first page
              </PillLink>
            }
          />
        ) : closed ? (
          <EmptyState
            title="nothing closed yet"
            description="Each report you decide is kept here, with who decided it and when."
            action={
              <PillLink href={addressOf(false)} fullWidth={false}>
                see open reports
              </PillLink>
            }
          />
        ) : (
          <EmptyState
            title="no open reports"
            description="A report appears here as soon as somebody sends one."
            action={
              <PillLink href={addressOf(true)} variant="secondary" fullWidth={false}>
                see closed reports
              </PillLink>
            }
          />
        )}

        {cases.length && (page > 1 || hasOlder) ? (
          <nav aria-label="pages of reports" className="flex flex-wrap justify-center gap-s8 pt-s32">
            {page > 1 ? (
              <PillLink href={addressOf(closed, page - 1)} size="compact" variant="secondary" fullWidth={false}>
                newer reports
              </PillLink>
            ) : null}
            {hasOlder ? (
              <PillLink href={addressOf(closed, page + 1)} size="compact" variant="secondary" fullWidth={false}>
                older reports
              </PillLink>
            ) : null}
          </nav>
        ) : null}
      </PageFrame>
    );
  } catch (error) {
    if (error instanceof AuthorizationError) return <NotAnAdmin />;
    return describeLoadFailure(error, {
      next: "/admin/reports",
      signedOutTitle: "sign in to see reports",
      what: "the reports"
    });
  }
}

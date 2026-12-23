// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthenticationError } from "@/lib/auth";

const rpc = vi.hoisted(() => vi.fn());
const admin = vi.hoisted(() => ({ getRequiredAdminUser: vi.fn() }));
const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ refresh: vi.fn() })
}));
vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    rpc,
    storage: {
      from: () => ({
        createSignedUrls: async (paths: string[]) => ({
          data: paths.map((path) => ({ path, signedUrl: `https://photos.test/${path}` })),
          error: null
        })
      })
    }
  })
}));
vi.mock("@/lib/admin", async (original) => ({ ...(await original<object>()), ...admin }));

const { AuthorizationError } = await import("@/lib/admin");
const { default: AdminReportsPage } = await import("@/app/admin/reports/page");
const { closeReportAction, takeListingDownAction } = await import("@/app/admin/reports/actions");

const REPORT = "11111111-1111-4111-8111-111111111111";
const LISTING = "22222222-2222-4222-8222-222222222222";
const SELLER = "33333333-3333-4333-8333-333333333333";

const reported = (change: object = {}) => ({
  newest_report_id: REPORT,
  reported_at: "2026-12-22T20:00:00.123456+00:00",
  report_count: 2,
  people: 2,
  listing_id: LISTING,
  title: "Wool Coat",
  description: "Barely worn.",
  photo_uris: [`${SELLER}/a.jpg`, "someone-else/b.jpg"],
  status: "live",
  removed: false,
  seller_id: SELLER,
  seller_name: "Maya",
  outcome: null,
  decided_at: null,
  decided_by: null,
  reports: [
    { id: REPORT, reason: "spam: Posted ten times", created_at: "2026-12-22T20:00:00.123456+00:00" },
    { id: LISTING, reason: "This is my own photo", created_at: "2026-12-20T00:00:00+00:00" }
  ],
  ...change
});

const answer = (cases: object[], total = cases.length) => rpc.mockResolvedValue({ data: { total, cases }, error: null });
const open = async (query: Record<string, string> = {}) =>
  render(await AdminReportsPage({ searchParams: Promise.resolve(query) }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  admin.getRequiredAdminUser.mockResolvedValue({ id: "admin-1", email: "a@b.test" });
});
afterEach(cleanup);

describe("who can use it", () => {
  it("shows nothing to somebody who is not an administrator, and reads nothing", async () => {
    admin.getRequiredAdminUser.mockRejectedValue(new AuthorizationError());
    await open();
    expect(screen.getByRole("heading", { name: "this page is for the garderobe team" })).toBeInTheDocument();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("asks a signed-out visitor to sign in", async () => {
    admin.getRequiredAdminUser.mockRejectedValue(new AuthenticationError());
    await open();
    expect(screen.getByRole("link", { name: "sign in" })).toHaveAttribute("href", "/sign-in?next=%2Fadmin%2Freports");
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([takeListingDownAction, closeReportAction])("refuses each action to anybody else", async (action) => {
    for (const refusal of [new AuthorizationError(), new AuthenticationError()]) {
      admin.getRequiredAdminUser.mockRejectedValue(refusal);
      expect((await action(REPORT)).status).toBe("error");
    }
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("the list", () => {
  it("shows what was reported, by how many people, with the reason apart from the note", async () => {
    answer([reported()]);
    await open();
    expect(rpc).toHaveBeenCalledWith("list_listing_reports", { p_closed: false, p_limit: 20, p_offset: 0 });
    const item = within(screen.getByRole("article", { name: "wool coat" }));
    expect(item.getByText("Listed by Maya. Reported by 2 people, most recently on 23 December 2026.")).toBeInTheDocument();
    expect(item.getByText("spam")).toBeInTheDocument();
    expect(item.getByText("Posted ten times")).toBeInTheDocument();
    expect(item.getByText("This is my own photo")).toBeInTheDocument();
    expect(item.getByRole("link", { name: "open the listing" })).toHaveAttribute("href", `/local/${LISTING}`);
    expect(item.getAllByRole("img")).toHaveLength(1);
  });

  it("keeps closed reports behind their filter, with who decided and when", async () => {
    answer([
      reported({
        status: "withdrawn",
        removed: true,
        outcome: "taken down",
        decided_at: "2026-12-23T01:00:00+00:00",
        decided_by: "a@b.test"
      })
    ]);
    await open({ show: "closed", page: "2" });
    expect(rpc).toHaveBeenCalledWith("list_listing_reports", { p_closed: true, p_limit: 20, p_offset: 20 });
    expect(screen.getByText("Taken down by a@b.test on 23 December 2026.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /take it down|close/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "newer reports" })).toHaveAttribute("href", "/admin/reports?show=closed");
  });

  it("offers only to close a report about a piece that has sold", async () => {
    answer([reported({ status: "sold" })]);
    await open();
    expect(screen.queryByRole("button", { name: "take it down" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /close, no action/ })).toBeInTheDocument();
  });

  it("has an empty state, and a calm error before the migration has run", async () => {
    answer([]);
    await open({ page: "nonsense" });
    expect(screen.getByRole("heading", { name: "no open reports" })).toBeInTheDocument();
    cleanup();
    rpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "function not found" } });
    await open();
    expect(screen.getByRole("heading", { name: "we could not load the reports" })).toBeInTheDocument();
    expect(screen.queryByText(/PGRST202|function/)).not.toBeInTheDocument();
  });
});

describe("deciding", () => {
  it("asks first, then takes the listing down in the administrator's name", async () => {
    answer([reported()]);
    await open();
    rpc.mockResolvedValue({ data: "taken down", error: null });
    fireEvent.click(screen.getByRole("button", { name: "take it down" }));
    expect(rpc).toHaveBeenCalledTimes(1);
    const dialog = within(screen.getByRole("dialog"));
    await act(async () => fireEvent.click(dialog.getByRole("button", { name: /take it down/ })));
    expect(rpc).toHaveBeenLastCalledWith("decide_listing_report", {
      p_report_id: REPORT,
      p_outcome: "taken down",
      p_decided_by: "admin-1"
    });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/reports");
  });

  it("says what was decided first when somebody else got there", async () => {
    rpc.mockResolvedValue({ data: "no action", error: null });
    expect(await takeListingDownAction(REPORT)).toEqual({
      status: "success",
      message: "someone had already closed this report with no action"
    });
  });

  it("explains a sold piece, and never repeats a database message", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "conflict" } });
    expect((await takeListingDownAction(REPORT)).message).toMatch(/already sold/);
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "secret detail" } });
    expect((await closeReportAction(REPORT)).message).toBe("We could not save that decision. Try again.");
    rpc.mockClear();
    expect((await closeReportAction("not an id")).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("shows a failure beside the report", async () => {
    answer([reported()]);
    await open();
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "x" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /close, no action/ })));
    expect(screen.getByRole("alert")).toHaveTextContent("We could not save that decision. Try again.");
  });
});

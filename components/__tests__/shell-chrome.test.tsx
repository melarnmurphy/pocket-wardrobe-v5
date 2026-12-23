// @vitest-environment jsdom
import { Suspense } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { listNotificationsAction, markAllNotificationsReadAction, location } = vi.hoisted(() => ({
  listNotificationsAction: vi.fn(),
  markAllNotificationsReadAction: vi.fn(),
  location: { pathname: "/wardrobe", search: "" }
}));
vi.mock("@/app/notifications-actions", () => ({ listNotificationsAction, markAllNotificationsReadAction }));
vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
  useSearchParams: () => new URLSearchParams(location.search)
}));

import { NavigationProgress } from "@/components/navigation-progress";
import { NotificationsBell } from "@/components/notifications-bell";
import { NotificationsProvider } from "@/components/notifications-provider";
import { SidebarNav } from "@/components/sidebar-nav";

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(location, { pathname: "/wardrobe", search: "" });
  window.history.replaceState(null, "", "/wardrobe");
  listNotificationsAction.mockResolvedValue([
    { id: "n1", title: "New offer", body: "", read_at: null, subject_kind: null, subject_id: null }
  ]);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("notifications", () => {
  it("fetches once for two bells, and reading in one clears both", async () => {
    render(
      <NotificationsProvider>
        <NotificationsBell />
        <NotificationsBell />
      </NotificationsProvider>
    );
    await waitFor(() => expect(screen.getAllByText("1")).toHaveLength(2));
    expect(listNotificationsAction).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getAllByLabelText("notifications, 1 unread")[0]);
    fireEvent.click(screen.getByText("mark all read"));
    await waitFor(() => expect(screen.queryByText("1")).not.toBeInTheDocument());
  });
});

describe("SidebarNav", () => {
  it("shows its links before the counts arrive", async () => {
    let arrive = (_counts: object) => {};
    const counts = new Promise<never>((resolve) => (arrive = resolve as never));
    await act(async () => {
      render(
        <Suspense fallback="everything is waiting">
          <SidebarNav counts={counts} />
        </Suspense>
      );
    });
    expect(screen.getByRole("link", { name: "wardrobe" })).toBeInTheDocument();
    expect(screen.queryByText("everything is waiting")).not.toBeInTheDocument();

    await act(async () => arrive({ wardrobe: 12, looks: 3, wishlist: 0, letGo: 0, nearby: 0, handovers: 0 }));
    expect(screen.getByText("12")).toBeInTheDocument();
  });
});

/* eslint-disable @next/next/no-html-link-for-pages -- next/link needs a mounted router, and the bar listens for plain anchors. */
describe("NavigationProgress", () => {
  const page = () => (
    <>
      <NavigationProgress />
      <a href="/wardrobe?sort=new" onClick={(event) => event.preventDefault()}>sort</a>
      <a href="/outfits" onClick={(event) => event.preventDefault()}>looks</a>
    </>
  );

  it("clears as soon as a query-only link arrives", () => {
    vi.useFakeTimers();
    const { rerender } = render(page());
    fireEvent.click(screen.getByText("sort"));
    act(() => vi.advanceTimersByTime(250));
    expect(screen.getByRole("status")).toBeInTheDocument();

    location.search = "sort=new";
    rerender(page());
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("leaves a link to another page to that page's skeleton", () => {
    vi.useFakeTimers();
    render(page());
    fireEvent.click(screen.getByText("looks"));
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});

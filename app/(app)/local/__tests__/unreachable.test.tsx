// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthenticationError } from "@/lib/auth";
import { BackendError } from "@/lib/backend/errors";

const backend = vi.hoisted(() => ({
  getListing: vi.fn(),
  listThreads: vi.fn(),
  getThread: vi.fn(),
  searchNearbyListings: vi.fn()
}));
const refresh = vi.hoisted(() => vi.fn());
const getOrCreateProfile = vi.hoisted(() => vi.fn());

vi.mock("@/lib/backend", () => backend);
vi.mock("next/navigation", async (original) => ({ ...(await original<object>()), useRouter: () => ({ refresh }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/domain/profile/service", () => ({ getOrCreateProfile }));
vi.mock("@/lib/domain/wardrobe/service", () => ({ getGarmentById: vi.fn(async () => null), listGarments: vi.fn(async () => []) }));
vi.mock("@/app/local/actions", () => ({}));

import ListingPage from "@/app/local/[id]/page";
import SellPage from "@/app/local/list/[garmentId]/page";
import NearbyPage from "@/app/local/nearby/page";
import ThreadPage from "@/app/local/threads/[id]/page";
import ThreadsPage from "@/app/local/threads/page";

const id = "6f1e2b1a-3c4d-4e5f-8a9b-0c1d2e3f4a5b";
const PAGES: [string, () => Promise<unknown>][] = [
  ["nearby", () => NearbyPage({ searchParams: Promise.resolve({}) } as never)],
  ["listing", () => ListingPage({ params: Promise.resolve({ id }) })],
  ["selling", () => SellPage({ params: Promise.resolve({ garmentId: id }) })],
  ["threads", () => ThreadsPage()],
  ["one thread", () => ThreadPage({ params: Promise.resolve({ id }) })]
];

function everythingFailsWith(error: Error) {
  for (const mock of [...Object.values(backend), getOrCreateProfile]) mock.mockRejectedValue(error);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(cleanup);

describe.each(PAGES)("%s", (_name, page) => {
  it("offers another try when the API cannot be reached", async () => {
    everythingFailsWith(new BackendError("unavailable", "Garderobe could not be reached.", { requestId: "req-1" }));
    render((await page()) as React.ReactElement);
    expect(screen.getByRole("alert")).toHaveTextContent(/req-1/);
    fireEvent.click(screen.getByRole("button", { name: "try again" }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("asks a signed-out person to sign in", async () => {
    everythingFailsWith(new AuthenticationError());
    render((await page()) as React.ReactElement);
    expect(screen.getByRole("link", { name: "sign in" })).toBeInTheDocument();
  });
});

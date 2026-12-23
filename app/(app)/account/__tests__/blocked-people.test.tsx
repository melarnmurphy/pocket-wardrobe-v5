// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BlockedPeople } from "@/app/account/blocked-people";
import { unblockPersonAction } from "@/app/account/actions";
import { listBlocks } from "@/lib/backend";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/backend", () => ({ listBlocks: vi.fn() }));
vi.mock("@/app/account/actions", () => ({ unblockPersonAction: vi.fn() }));

const SAM = { user_id: "33333333-3333-3333-3333-333333333333", local_name: "sam", blocked_at: "2026-01-01T00:00:00Z" };

afterEach(cleanup);
beforeEach(() => vi.clearAllMocks());

describe("BlockedPeople", () => {
  it("says when nobody is blocked", async () => {
    vi.mocked(listBlocks).mockResolvedValue([]);
    render(await BlockedPeople());
    expect(screen.getByText(/haven't blocked anyone/i)).toBeInTheDocument();
  });

  it("lists each blocked person, then refreshes after unblocking one", async () => {
    vi.mocked(listBlocks).mockResolvedValue([SAM]);
    vi.mocked(unblockPersonAction).mockResolvedValue({ status: "success" });
    render(await BlockedPeople());

    expect(screen.getByText("blocked · 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "unblock sam" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(unblockPersonAction).toHaveBeenCalledWith(SAM.user_id);
  });

  it("does not refresh when unblocking fails", async () => {
    vi.mocked(listBlocks).mockResolvedValue([SAM]);
    vi.mocked(unblockPersonAction).mockResolvedValue({ status: "error", message: "No." });
    render(await BlockedPeople());
    fireEvent.click(screen.getByRole("button", { name: "unblock sam" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "unblock sam" })).not.toHaveAttribute("aria-busy", "true"));
    expect(refresh).not.toHaveBeenCalled();
  });

  it("never claims that nobody is blocked when the API cannot be reached", async () => {
    vi.mocked(listBlocks).mockRejectedValue(new Error("connect ECONNREFUSED"));
    render(await BlockedPeople());
    expect(screen.getByText(/could not load the people you have blocked/i)).toBeInTheDocument();
    expect(screen.queryByText(/haven't blocked anyone/i)).not.toBeInTheDocument();
  });
});

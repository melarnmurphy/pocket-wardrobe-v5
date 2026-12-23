import { beforeEach, describe, expect, it, vi } from "vitest";
import { BackendError } from "@/lib/backend/errors";

const backend = vi.hoisted(() => ({
  startThread: vi.fn(),
  makeOffer: vi.fn(),
  sendMessage: vi.fn(),
  getThread: vi.fn(),
  listThreads: vi.fn(),
  rescheduleHandover: vi.fn(),
  proposeHandover: vi.fn(),
  releaseReservation: vi.fn()
}));
vi.mock("@/lib/backend", () => backend);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/domain/profile/service", () => ({}));

import { changeConversationAction, startOfferAction } from "@/app/local/actions";

const plan = { place_name: "norwood library", place_suburb: "Norwood", at: "2027-01-09T03:30:00.000Z" };

beforeEach(() => {
  vi.resetAllMocks();
  backend.getThread.mockResolvedValue({ thread: { id: "t1" } });
  backend.listThreads.mockResolvedValue([]);
});

describe("startOfferAction", () => {
  it("opens the conversation and makes the offer in one call, with its key", async () => {
    backend.startThread.mockResolvedValue({ id: "t1" });
    const offer = { listingId: "l1", offerCents: 4000, message: "", idempotencyKey: "k1" };
    expect(await startOfferAction(offer)).toEqual({ status: "success", threadId: "t1" });
    expect(backend.startThread).toHaveBeenCalledExactlyOnceWith({
      listing_id: "l1",
      offer_cents: 4000,
      message: null,
      idempotency_key: "k1"
    });
  });
});

describe("changeConversationAction", () => {
  it("returns the new message ID with the thread as it now stands", async () => {
    backend.sendMessage.mockResolvedValue({ id: "m1" });
    expect(await changeConversationAction("t1", { type: "send", body: "hi", idempotencyKey: "k1" })).toEqual({
      status: "success",
      createdId: "m1",
      conversation: { detail: { thread: { id: "t1" } }, threads: [] }
    });
  });

  it("passes the API's own words and code back, with a fresh thread", async () => {
    backend.releaseReservation.mockRejectedValue(new BackendError("conflict", "Cancel the handover first."));
    expect(await changeConversationAction("t1", { type: "release" })).toMatchObject({
      status: "error",
      code: "conflict",
      message: "Cancel the handover first.",
      conversation: { detail: { thread: { id: "t1" } } }
    });
  });

  it("does not wait for a second failure when the API cannot be reached", async () => {
    backend.sendMessage.mockRejectedValue(new BackendError("unavailable", "Garderobe could not be reached."));
    const result = await changeConversationAction("t1", { type: "send", body: "hi", idempotencyKey: "k1" });
    expect(result).toMatchObject({ status: "error", code: "unavailable", conversation: null });
    expect(backend.getThread).not.toHaveBeenCalled();
  });

  it("moves a plan in one call, so that it is never without one", async () => {
    await changeConversationAction("t1", { type: "reschedule", handoverId: "h1", plan });
    expect(backend.rescheduleHandover).toHaveBeenCalledExactlyOnceWith("h1", plan);
    expect(backend.proposeHandover).not.toHaveBeenCalled();
  });

  it("sends the key with a message and with an offer", async () => {
    backend.sendMessage.mockResolvedValue({ id: "m1" });
    await changeConversationAction("t1", { type: "send", body: "hi", idempotencyKey: "k1" });
    expect(backend.sendMessage).toHaveBeenCalledWith("t1", "hi", "k1");
    await changeConversationAction("t1", { type: "offer", offerCents: 4000, idempotencyKey: "k2" });
    expect(backend.makeOffer).toHaveBeenCalledWith("t1", { offer_cents: 4000, body: null, idempotency_key: "k2" });
  });
});

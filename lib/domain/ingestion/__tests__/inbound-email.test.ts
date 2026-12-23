import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createForwardedEmailSourceAndDrafts,
  parseForwardingRecipient
} from "@/lib/domain/ingestion/inbound-email";

const { from, createNotification } = vi.hoisted(() => ({ from: vi.fn(), createNotification: vi.fn() }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({ from }) }));
vi.mock("@/lib/domain/notifications/service", () => ({ createNotification }));

const USER_ID = "11111111-1111-4111-8111-111111111111";
const email = {
  userId: USER_ID,
  fromAddress: "orders@shop.example",
  subject: "Your order",
  text: "MYER\nBasque Wool Blend Blazer AUD 179.95\nCotton Shirt AUD 49.95"
};
type Result = { data: { id: string } | null; error: { message: string } | null };

const insertSource = vi.fn();
const insertDraft = vi.fn();
const updateSource = vi.fn();
const inserted = (result: Result) => ({ select: () => ({ single: async () => result }) });
const failed: Result = { data: null, error: { message: "insert failed" } };

describe("createForwardedEmailSourceAndDrafts", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    let drafts = 0;
    insertSource.mockReturnValue(inserted({ data: { id: "source-1" }, error: null }));
    insertDraft.mockImplementation(() => inserted({ data: { id: `draft-${++drafts}` }, error: null }));
    updateSource.mockReturnValue({ eq: async () => ({ error: null }) });
    createNotification.mockResolvedValue(undefined);
    from.mockImplementation((table: string) =>
      table === "garment_sources" ? { insert: insertSource, update: updateSource } : { insert: insertDraft }
    );
  });

  it("saves one pending draft for each item, for the addressed user", async () => {
    const result = await createForwardedEmailSourceAndDrafts(email);

    expect(result).toEqual({ sourceId: "source-1", draftIds: ["draft-1", "draft-2"] });
    expect(insertSource.mock.calls[0][0]).toMatchObject({ user_id: USER_ID, source_type: "forwarded_email" });
    expect(insertDraft.mock.calls[0][0]).toMatchObject({
      user_id: USER_ID,
      source_id: "source-1",
      status: "pending",
      draft_payload_json: { purchase_price: 179.95, purchase_currency: "AUD", source_type: "forwarded_email" }
    });
    expect(updateSource).toHaveBeenCalledWith({ parse_status: "completed" });
    expect(createNotification).toHaveBeenCalledWith(expect.objectContaining({ userId: USER_ID, subjectId: "source-1" }));
  });

  it("asks for a review when only some items were saved", async () => {
    insertDraft.mockReturnValueOnce(inserted(failed));

    expect((await createForwardedEmailSourceAndDrafts(email)).draftIds).toHaveLength(1);
    expect(updateSource).toHaveBeenCalledWith({ parse_status: "requires_review" });
  });

  it("fails when nothing could be saved, so that the provider sends the email again", async () => {
    insertDraft.mockReturnValue(inserted(failed));
    await expect(createForwardedEmailSourceAndDrafts(email)).rejects.toThrow(/could not be saved/);

    insertSource.mockReturnValue(inserted(failed));
    await expect(createForwardedEmailSourceAndDrafts(email)).rejects.toThrow("insert failed");
  });

  it("still succeeds when the notification fails, so that the drafts are not repeated", async () => {
    createNotification.mockRejectedValue(new Error("notifications are down"));
    expect((await createForwardedEmailSourceAndDrafts(email)).draftIds).toHaveLength(2);
  });
});

describe("parseForwardingRecipient", () => {
  it.each([
    `u-${USER_ID}@in.garderobe.example`,
    `Esther <u-${USER_ID}@in.garderobe.example>`,
    `other@shop.example, u-${USER_ID}@in.garderobe.example`
  ])("finds the user in %s", (address) => {
    expect(parseForwardingRecipient(address)).toBe(USER_ID);
  });

  it.each(["hello@garderobe.example", "u-123@garderobe.example", `menu-${USER_ID}@x.example`, `u-${USER_ID}0@x.example`])(
    "ignores %s",
    (address) => {
      expect(parseForwardingRecipient(address)).toBeNull();
    }
  );
});

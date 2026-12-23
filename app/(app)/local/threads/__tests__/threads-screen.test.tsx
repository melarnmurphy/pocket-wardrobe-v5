// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThreadsScreen } from "@/app/local/threads/threads-screen";
import type { ThreadDetail, ThreadMessage, ThreadSummary } from "@/lib/backend/schemas";

const live = vi.hoisted(() => ({ announce: () => {} }));
const actions = vi.hoisted(() => ({
  changeConversationAction: vi.fn(),
  refreshConversationAction: vi.fn(),
  listThreadsAction: vi.fn(),
  markThreadReadAction: vi.fn(),
  reportListingAction: vi.fn(),
  searchSuburbsAction: vi.fn(),
  confirmAgeAction: vi.fn(),
  declineAgeAction: vi.fn(),
  markSafetyBriefSeenAction: vi.fn()
}));
vi.mock("@/app/local/actions", () => actions);
vi.mock("next/navigation", () => ({ usePathname: () => window.location.pathname, useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => {
    const channel = {
      on: (_type: string, _filter: object, listener: () => void) => {
        live.announce = listener;
        return channel;
      },
      subscribe: (listener: (status: string) => void) => {
        listener("SUBSCRIBED");
        return channel;
      }
    };
    return { channel: () => channel, removeChannel: vi.fn() };
  }
}));

const scrollIntoView = vi.fn();
beforeEach(() => {
  vi.resetAllMocks();
  window.history.replaceState(null, "", "/local/threads/t1");
  Element.prototype.scrollIntoView = scrollIntoView;
  window.matchMedia = vi.fn(() => ({ matches: false })) as never;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    }
  );
  actions.markThreadReadAction.mockResolvedValue({ status: "success" });
  actions.searchSuburbsAction.mockResolvedValue({ status: "success", suburbs: [] });
});
afterEach(cleanup);

const PAST = "2026-01-10T03:30:00.000Z";
const FUTURE = "2099-01-10T03:30:00.000Z";

const message = (id: string, change: Partial<ThreadMessage> = {}): ThreadMessage => ({
  id,
  sender_id: "them",
  is_mine: false,
  kind: "text",
  body: "hello",
  offer_cents: null,
  offer_status: null,
  sent_at: "2026-12-20T03:30:00.000Z",
  read_at: null,
  ...change
});
const plan = (change: object = {}) => ({
  id: "h1",
  place_name: "norwood library",
  place_suburb: "Norwood",
  place_note: null,
  at: FUTURE,
  proposed_by: "them",
  proposed_by_me: false,
  state: "proposed",
  payment_method: null,
  paid_cents: null,
  buyer_confirmed: false,
  seller_confirmed: false,
  confirmed_by_me: false,
  completed_at: null,
  no_show_by: null,
  ...change
});

type Parts = { thread?: object; listing?: object; counterpart?: object; messages?: ThreadMessage[]; handover?: object | null; suggestion?: object | null };
const detail = ({ thread, listing, counterpart, messages = [message("m1")], handover = null, suggestion = null }: Parts = {}) =>
  ({
    thread: { id: "t1", state: "open", my_role: "buyer", is_closed: false, takes_messages: true, can_release: false, last_message_at: PAST, created_at: PAST, ...thread },
    listing: { id: "l1", title: "Linen shirt", photo_url: null, status: "live", ask_cents: 4500, agreed_price_cents: null, sold_for_cents: null, ...listing },
    counterpart: { id: "them", name: "Maya", suburb: "Norwood", completed_handovers: 2, no_shows: 0, member_since: null, id_checked_on: null, id_check_mode: null, ...counterpart },
    messages,
    handover,
    suggested_handover: suggestion
  }) as unknown as ThreadDetail;
const summary = (change: Partial<ThreadSummary> = {}) =>
  ({
    id: "t1",
    listing_id: "l1",
    listing_title: "Linen shirt",
    listing_photo_url: null,
    listing_status: "live",
    ask_cents: 4500,
    state: "open",
    counterpart_id: "them",
    counterpart_name: "Maya",
    my_role: "buyer",
    last_message_body: "hello",
    last_message_at: PAST,
    unread_count: 0,
    ...change
  }) as ThreadSummary;

const show = (parts?: Parts, threads = [summary()]) => render(<ThreadsScreen threads={threads} detail={detail(parts)} />);
const button = (name: string | RegExp) => screen.queryByRole("button", { name });
const press = (name: string | RegExp) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
const write = (text: string) => fireEvent.change(screen.getByLabelText("message maya"), { target: { value: text } });
const changed = (parts: Parts, createdId: string | null = null) => ({
  status: "success",
  createdId,
  conversation: { detail: detail(parts), threads: [summary()] }
});
const offer = (change: Partial<ThreadMessage> = {}) =>
  message("o1", { kind: "offer", body: "", offer_cents: 4000, offer_status: "pending", ...change });

describe("sending a message", () => {
  it("shows it at once, then exactly once when the API has it", async () => {
    let finish: (value: unknown) => void = () => {};
    actions.changeConversationAction.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    show();
    write("still there?");
    await press("send");
    expect(screen.getByText("still there?")).toBeInTheDocument();
    expect(screen.getByText("sending")).toBeInTheDocument();
    expect(screen.getByLabelText("message maya")).toHaveValue("");

    const mine = message("m2", { is_mine: true, body: "still there?" });
    await act(async () => finish(changed({ messages: [message("m1"), mine] }, "m2")));
    expect(screen.getAllByText("still there?")).toHaveLength(1);
    expect(screen.queryByText("sending")).not.toBeInTheDocument();
  });

  it("sends once when a double press arrives", async () => {
    actions.changeConversationAction.mockReturnValue(new Promise(() => {}));
    show();
    write("hi");
    await press("send");
    await press("send");
    expect(actions.changeConversationAction).toHaveBeenCalledOnce();
  });

  it("keeps a failed message and sends it again", async () => {
    actions.changeConversationAction.mockRejectedValueOnce(new Error("offline"));
    show();
    write("hi maya");
    await press("send");
    expect(screen.getByText(/not sent/)).toBeInTheDocument();

    actions.changeConversationAction.mockResolvedValueOnce(
      changed({ messages: [message("m1"), message("m2", { is_mine: true, body: "hi maya" })] }, "m2")
    );
    await press("send again");
    await waitFor(() => expect(screen.queryByText(/not sent/)).not.toBeInTheDocument());
    expect(actions.changeConversationAction).toHaveBeenCalledTimes(2);
    expect(screen.getAllByText("hi maya")).toHaveLength(1);
    // The same key lets the API recognise the message if only its answer was lost.
    const [first, second] = actions.changeConversationAction.mock.calls.map((call) => call[1]);
    expect(first.idempotencyKey).toEqual(expect.any(String));
    expect(second).toEqual(first);
  });

  it("puts the words back when the person stops at the age question", async () => {
    actions.changeConversationAction.mockResolvedValue({ status: "error", code: "age_check_required", message: "", conversation: null });
    show();
    write("hi maya");
    await press("send");
    await press(/dismiss/i);
    expect(screen.getByLabelText("message maya")).toHaveValue("hi maya");
  });
});

describe("live updates", () => {
  it("refetches the open thread when any message arrives", async () => {
    show();
    actions.refreshConversationAction.mockResolvedValue({
      status: "success",
      conversation: { detail: detail({ messages: [message("m1"), message("m2", { body: "saturday works" })] }), threads: [summary()] }
    });
    act(() => live.announce());
    expect(await screen.findByText("saturday works")).toBeInTheDocument();
  });

  it("keeps the thread when a background refetch fails", async () => {
    show();
    actions.refreshConversationAction.mockResolvedValue({ status: "error", code: "unavailable", message: "no" });
    act(() => live.announce());
    await waitFor(() => expect(actions.refreshConversationAction).toHaveBeenCalled());
    expect(within(screen.getByRole("region")).getByText("hello")).toBeInTheDocument();
  });

  it("marks an unread thread as read", async () => {
    show(undefined, [summary({ unread_count: 2 })]);
    await waitFor(() => expect(actions.markThreadReadAction).toHaveBeenCalledExactlyOnceWith("t1"));
  });
});

describe("offers", () => {
  it("lets the person who received one accept, counter or decline", async () => {
    actions.changeConversationAction.mockResolvedValue(changed({}));
    show({ thread: { my_role: "seller" }, messages: [offer()] });
    expect(button("counter")).toBeInTheDocument();
    expect(button("withdraw offer")).not.toBeInTheDocument();
    await press("accept");
    expect(actions.changeConversationAction).toHaveBeenCalledWith("t1", { type: "accept-offer", offerId: "o1" });
  });

  it("asks before declining", async () => {
    actions.changeConversationAction.mockResolvedValue(changed({}));
    show({ thread: { my_role: "seller" }, messages: [offer()] });
    await press("decline");
    expect(actions.changeConversationAction).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "decline" })));
    expect(actions.changeConversationAction).toHaveBeenCalledWith("t1", { type: "decline-offer", offerId: "o1" });
  });

  it("lets the person who sent one only withdraw it", () => {
    show({ messages: [offer({ is_mine: true })] });
    expect(button("withdraw offer")).toBeInTheDocument();
    expect(button("accept")).not.toBeInTheDocument();
  });

  it("shows the API's reason beside the offer", async () => {
    actions.changeConversationAction.mockResolvedValue({ status: "error", code: "conflict", message: "This offer was withdrawn.", conversation: null });
    show({ thread: { my_role: "seller" }, messages: [offer()] });
    await press("accept");
    expect(screen.getByText("This offer was withdrawn.")).toBeInTheDocument();
  });
});

describe("a held piece", () => {
  const held = { thread: { can_release: true }, listing: { status: "reserved", agreed_price_cents: 4000 } };

  it("lets each person release it, in their own words", async () => {
    actions.changeConversationAction.mockResolvedValue(changed({}));
    show({ ...held, thread: { can_release: true, my_role: "seller" } });
    expect(button("release this piece")).toBeInTheDocument();
    cleanup();
    show(held);
    await press("I can't take it");
    expect(actions.changeConversationAction).not.toHaveBeenCalled();
    await press("let it go");
    expect(actions.changeConversationAction).toHaveBeenCalledWith("t1", { type: "release" });
  });

  it("invites a new time after a cancelled handover, rather than saying it is over", () => {
    show({ ...held, handover: plan({ state: "cancelled" }) });
    expect(screen.getByText(/still held for you. Suggest another time/)).toBeInTheDocument();
    expect(button("suggest another time")).toBeInTheDocument();
  });

  it("hides the release while a handover is agreed", () => {
    show({ ...held, thread: { can_release: false, state: "handover arranged" }, handover: plan({ state: "agreed" }) });
    expect(button("I can't take it")).not.toBeInTheDocument();
    expect(button("cancel")).toBeInTheDocument();
  });
});

describe("an ID check", () => {
  const badge = () => screen.queryAllByRole("button", { name: "ID checked (test)" });

  it("shows beside the name and again when planning to meet", async () => {
    show({ counterpart: { id_checked_on: "2026-12-01", id_check_mode: "test" } });
    expect(badge()).toHaveLength(1);
    expect(badge()[0].closest("a")).toBeNull();
    await press("plan a handover");
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "ID checked (test)" })).toBeInTheDocument();
  });

  it("says nothing about somebody without one", async () => {
    show();
    await press("plan a handover");
    expect(screen.queryByText(/ID check/i)).not.toBeInTheDocument();
  });
});

describe("handovers", () => {
  it("does not promise to reserve a piece that is already held", () => {
    show({ thread: { can_release: true }, listing: { status: "reserved" }, handover: plan() });
    expect(screen.getByText(/already reserved/)).toBeInTheDocument();
    expect(screen.queryByText(/Agreeing reserves/)).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "suggest another time" })).toHaveLength(1);
  });

  it("lets the other person answer a proposal, and the proposer withdraw it", () => {
    show({ handover: plan() });
    expect(button("agree")).toBeInTheDocument();
    cleanup();
    show({ handover: plan({ proposed_by_me: true }) });
    expect(button("agree")).not.toBeInTheDocument();
    expect(button("withdraw")).toBeInTheDocument();
  });

  it("offers a no-show only after the time, and only when nobody has confirmed", async () => {
    show({ handover: plan({ state: "agreed" }) });
    await act(() => new Promise((resolve) => setTimeout(resolve, 5)));
    expect(button("they did not come")).not.toBeInTheDocument();
    cleanup();
    show({ handover: plan({ state: "agreed", at: PAST }) });
    expect(await screen.findByRole("button", { name: "they did not come" })).toBeInTheDocument();
    cleanup();
    show({ handover: plan({ state: "agreed", at: PAST, seller_confirmed: true }) });
    await act(() => new Promise((resolve) => setTimeout(resolve, 5)));
    expect(button("they did not come")).not.toBeInTheDocument();
  });

  it("records how much was paid and how, starting from the agreed price", async () => {
    actions.changeConversationAction.mockResolvedValue(changed({}));
    show({ handover: plan({ state: "agreed" }), listing: { agreed_price_cents: 4000 } });
    await press("mark handed over");
    expect(screen.getByLabelText("amount paid")).toHaveValue("40");
    fireEvent.click(screen.getByLabelText("PayID"));
    await press("confirm handover");
    expect(actions.changeConversationAction).toHaveBeenCalledWith("t1", {
      type: "confirm",
      handoverId: "h1",
      paymentMethod: "payid",
      paidCents: 4000
    });
  });

  it("will not confirm an empty amount", async () => {
    show({ handover: plan({ state: "agreed" }) });
    await press("mark handed over");
    fireEvent.change(screen.getByLabelText("amount paid"), { target: { value: "" } });
    await press("confirm handover");
    expect(screen.getByText(/enter what was paid/i)).toBeInTheDocument();
    expect(actions.changeConversationAction).not.toHaveBeenCalled();
  });

  it("shows the plan that stands beside the change waiting for an answer", async () => {
    actions.changeConversationAction.mockResolvedValue(changed({}));
    show({
      thread: { state: "handover arranged" },
      handover: plan({ state: "agreed" }),
      suggestion: plan({ id: "h2", place_name: "the parade" })
    });
    const stands = within(screen.getByRole("region", { name: "handover at norwood library" }));
    const change = within(screen.getByRole("region", { name: "suggested change, handover at the parade" }));
    expect(stands.getByText("agreed")).toBeInTheDocument();
    expect(stands.queryByRole("button", { name: "suggest another time" })).not.toBeInTheDocument();
    expect(change.getByText(/The agreed plan stands unless you agree/)).toBeInTheDocument();
    await act(async () => fireEvent.click(change.getByRole("button", { name: "agree" })));
    expect(actions.changeConversationAction).toHaveBeenLastCalledWith("t1", { type: "agree", handoverId: "h2" });
  });

  it("withdraws a suggested change without touching the plan", async () => {
    actions.changeConversationAction.mockResolvedValue(changed({}));
    show({ handover: plan({ state: "agreed" }), suggestion: plan({ id: "h2", proposed_by_me: true }) });
    await press("withdraw");
    expect(actions.changeConversationAction).toHaveBeenCalledWith("t1", { type: "cancel", handoverId: "h2" });
  });

  it("replaces a plan with the new time, in Adelaide", async () => {
    actions.changeConversationAction.mockResolvedValue(changed({}));
    show({ handover: plan() });
    await press("suggest another time");
    fireEvent.change(screen.getByLabelText("day"), { target: { value: "2099-01-11" } });
    fireEvent.change(screen.getByLabelText("time"), { target: { value: "10:00" } });
    await press("send plan");
    expect(actions.changeConversationAction).toHaveBeenCalledWith("t1", {
      type: "reschedule",
      handoverId: "h1",
      plan: { place_name: "norwood library", place_suburb: "Norwood", place_note: null, at: "2099-01-10T23:30:00.000Z" }
    });
  });
});

describe("the end of a thread", () => {
  it("celebrates a finished sale and still takes messages", () => {
    show({
      thread: { state: "completed", is_closed: true, my_role: "seller" },
      listing: { status: "sold", sold_for_cents: 4000 },
      handover: plan({ state: "completed", paid_cents: 4000 })
    });
    expect(screen.getByText("it has a new home")).toBeInTheDocument();
    expect(screen.getByLabelText("message maya")).toBeInTheDocument();
    expect(screen.queryByText(/closed|blocked/i)).not.toBeInTheDocument();
  });

  it("says plainly that a blocked thread is closed", () => {
    show({ thread: { state: "blocked", is_closed: true, takes_messages: false } });
    expect(screen.getByText(/neither of you can write in it/i)).toBeInTheDocument();
    expect(screen.queryByLabelText("message maya")).not.toBeInTheDocument();
  });
});

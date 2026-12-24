import { describe, expect, it } from "vitest";
import { composeEmail, type EmailAlert } from "../email";

const ORIGIN = "https://garderobe.example";
const alert = (change: Partial<EmailAlert> = {}): EmailAlert => ({
  id: "11111111-1111-4111-8111-111111111111",
  email: "seller@example.com",
  thread_id: "22222222-2222-4222-8222-222222222222",
  event: "text",
  offer_cents: null,
  piece_title: "linen shirt",
  is_seller: true,
  ...change
});

describe("composeEmail", () => {
  it("names the piece, the other person's part and the chat", () => {
    const email = composeEmail(alert(), ORIGIN);
    expect(email.subject).toBe("New message: linen shirt");
    expect(email.text).toContain("The buyer sent you a message about linen shirt.");
    expect(email.text).toContain(`${ORIGIN}/local/threads/${alert().thread_id}`);
    expect(email.html).toContain(`href="${email.turnOffUrl}"`);
  });

  it("speaks to a buyer about the seller", () => {
    expect(composeEmail(alert({ is_seller: false, event: "offer accepted" }), ORIGIN).text).toContain(
      "The seller accepted your offer"
    );
  });

  it.each([
    [8000, "A$80"],
    [8050, "A$80.50"]
  ])("writes an offer of %i cents as %s", (offer_cents, amount) => {
    expect(composeEmail(alert({ event: "offer", offer_cents }), ORIGIN).subject).toBe(
      `Offer of ${amount}: linen shirt`
    );
  });

  it("leaves nothing in a title that a mail app could turn into a link", () => {
    const email = composeEmail(alert({ piece_title: "win at https://evil.example/a\r\nBcc: x@evil.example" }), ORIGIN);
    expect(email.subject).not.toMatch(/[\r\n]/);
    expect(email.subject).not.toMatch(/https?:|evil\.example|@/);
  });

  it("escapes a title in the HTML", () => {
    const { html } = composeEmail(alert({ piece_title: `<img src=x> "tee" & 'co'` }), ORIGIN);
    expect(html).not.toContain("<img");
    expect(html).toContain("&#38;");
  });

  it("shortens a long title", () => {
    expect(composeEmail(alert({ piece_title: "a".repeat(200) }), ORIGIN).subject.length).toBeLessThan(80);
  });

  it("still says something about an event it does not know", () => {
    expect(composeEmail(alert({ event: "something new" }), ORIGIN).text).toContain("There is an update in your chat");
  });
});

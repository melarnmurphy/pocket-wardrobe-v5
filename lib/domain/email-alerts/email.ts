/** What the database hands over for one email. See claim_email_alerts in migration 20261223094000. */
export type EmailAlert = {
  id: string;
  email: string;
  thread_id: string;
  event: string;
  offer_cents: number | null;
  piece_title: string;
  is_seller: boolean;
};

export type Email = { subject: string; text: string; html: string; turnOffUrl: string; oneClickUrl: string };

/**
 * A listing title is written by a person, and mail apps turn anything that looks
 * like an address into a link, so a title keeps nothing that could become one.
 */
function plainTitle(title: string): string {
  const plain = title
    .replace(/[\p{C}\s]+/gu, " ")
    .replace(/[:/\\@<>]+|\.(?=\S)/g, " ")
    .replace(/ +/g, " ")
    .trim();
  const letters = Array.from(plain);
  return letters.length > 60 ? `${letters.slice(0, 59).join("").trimEnd()}…` : plain || "your piece";
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}

function dollars(cents: number): string {
  return `A$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

/**
 * Says what happened and never quotes a message, because a stranger wrote it and
 * an inbox is easy to read over somebody's shoulder. The place stays in the chat too.
 */
function describe(alert: EmailAlert, piece: string): { subject: string; line: string } {
  const other = alert.is_seller ? "buyer" : "seller";
  const about = (subject: string, line: string) => ({ subject: `${subject}: ${piece}`, line });

  switch (alert.event) {
    case "text":
      return about("New message", `The ${other} sent you a message about ${piece}.`);
    case "offer":
      return alert.offer_cents === null
        ? about("New offer", `The ${other} made an offer for ${piece}.`)
        : about(`Offer of ${dollars(alert.offer_cents)}`, `The ${other} offered ${dollars(alert.offer_cents)} for ${piece}.`);
    case "handover proposal":
      return about("Meet-up suggested", `The ${other} suggested a time and place to hand over ${piece}.`);
    case "offer accepted":
      return about("Offer accepted", `The ${other} accepted your offer for ${piece}. You can arrange a meet-up now.`);
    case "offer declined":
      return about("Offer declined", `The ${other} declined your offer for ${piece}.`);
    case "handover agreed":
      return about("Meet-up agreed", `The ${other} agreed to your meet-up for ${piece}. The time and place are in the chat.`);
    case "handover declined":
      return about("Meet-up declined", `The ${other} cannot make the meet-up you suggested for ${piece}.`);
    case "handover cancelled":
      return about("Meet-up cancelled", `The ${other} cancelled the meet-up for ${piece}.`);
    case "handover confirmed":
      return about("Confirm the handover", `The ${other} confirmed the handover of ${piece}. It needs your confirmation too.`);
    case "handover completed":
      return about("Handover complete", `You have both confirmed the handover of ${piece}.`);
    case "no-show reported":
      return about("Missed meet-up", `The ${other} reported that you missed the meet-up for ${piece}.`);
    case "reservation released":
      return about("No longer reserved", `The ${other} ended the reservation of ${piece}.`);
    case "This piece has sold.":
      return about("Sold to somebody else", `The seller has sold ${piece} to somebody else.`);
    default:
      return about("Update", `There is an update in your chat about ${piece}.`);
  }
}

export function composeEmail(alert: EmailAlert, origin: string): Email {
  const { subject, line } = describe(alert, plainTitle(alert.piece_title));
  const chatUrl = new URL(`/local/threads/${alert.thread_id}`, origin).toString();
  const turnOffUrl = new URL(`/email-alerts/off?alert=${alert.id}`, origin).toString();
  const oneClickUrl = new URL(`/api/email-alerts/off?alert=${alert.id}`, origin).toString();
  const why = "You are getting this because you buy or sell nearby on Garderobe.";

  return {
    subject,
    turnOffUrl,
    oneClickUrl,
    text: `${line}\n\nOpen the chat: ${chatUrl}\n\n${why}\nTurn off email alerts: ${turnOffUrl}\n`,
    html: `<!doctype html><html lang="en-AU"><body style="margin:0;padding:32px 20px;background:#f3eee6;color:#1e1a17;font-family:Helvetica,Arial,sans-serif">
<div style="max-width:480px;margin:0 auto">
<p style="margin:0 0 24px;font-size:18px">garderobe</p>
<p style="margin:0 0 24px;font-size:16px;line-height:1.5">${escapeHtml(line)}</p>
<p style="margin:0 0 32px"><a href="${chatUrl}" style="display:inline-block;padding:14px 24px;border-radius:999px;background:#6b2822;color:#f3eee6;font-size:16px;text-decoration:none">Open the chat</a></p>
<p style="margin:0;font-size:13px;line-height:1.5;color:#5f564e">${why} <a href="${turnOffUrl}" style="color:#5f564e">Turn off email alerts</a></p>
</div></body></html>`
  };
}

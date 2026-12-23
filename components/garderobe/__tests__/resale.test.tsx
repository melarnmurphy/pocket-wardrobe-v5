// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { HandoverCard } from "@/components/garderobe/handover-card";
import { ListingCard } from "@/components/garderobe/listing-card";
import { OfferCard } from "@/components/garderobe/offer-card";
import { PriceGuide, type PriceGuideData } from "@/components/garderobe/price-guide";
import { SignedOutState } from "@/components/garderobe/states";
import { MapListPage } from "@/components/garderobe/templates";

afterEach(cleanup);

const sold: PriceGuideData = {
  basis: "sold",
  low_cents: 7800,
  high_cents: 11000,
  sample_size: 12,
  ask_position: "within",
  reasons: ["The range comes from 12 completed sales for similar pieces."],
  paid_cents: 18000,
  wear_count: 3,
  cost_per_wear_cents: 6000
};

const percent = (testId: string) => parseFloat(screen.getByTestId(testId).style.left);

describe("PriceGuide", () => {
  it("states the range, the sample and that the prices are sales", () => {
    render(<PriceGuide guide={sold} askCents={9500} audience="seller" />);
    expect(screen.getByText("A$78 to A$110")).toBeInTheDocument();
    expect(screen.getByText(/Based on 12 sold prices/)).toBeInTheDocument();
    expect(screen.getByText("Your ask of A$95 is within this range.")).toBeInTheDocument();
    const band = screen.getByTestId("price-band");
    expect(percent("price-marker")).toBeGreaterThan(percent("price-band"));
    expect(percent("price-marker")).toBeLessThan(percent("price-band") + parseFloat(band.style.width));
  });

  it("says when the figures are asking prices", () => {
    render(<PriceGuide guide={{ ...sold, basis: "asking", sample_size: 8 }} audience="seller" />);
    expect(screen.getByText(/Based on 8 asking prices, not sales/)).toBeInTheDocument();
    expect(screen.queryByText(/sold prices/)).not.toBeInTheDocument();
    expect(screen.queryByTestId("price-marker")).not.toBeInTheDocument();
  });

  it.each([100, 9500, 500000])("keeps an ask of %i cents on the track", (ask) => {
    render(<PriceGuide guide={sold} askCents={ask} audience="seller" />);
    expect(percent("price-marker")).toBeGreaterThanOrEqual(0);
    expect(percent("price-marker")).toBeLessThanOrEqual(100);
  });

  it("draws a single price when low and high are the same", () => {
    render(<PriceGuide guide={{ ...sold, high_cents: 7800 }} askCents={7800} audience="seller" />);
    expect(screen.getByText("A$78")).toBeInTheDocument();
    expect(percent("price-marker")).toBeGreaterThan(0);
  });

  it.each([
    { ...sold, basis: "insufficient" as const, low_cents: null, high_cents: null, sample_size: 3 },
    { ...sold, basis: "insufficient" as const, sample_size: 3 },
    { ...sold, low_cents: null, sample_size: 3 }
  ])("shows no range without enough to go on", (guide) => {
    render(<PriceGuide guide={guide} askCents={9500} audience="seller" />);
    expect(screen.getByRole("heading", { name: "not enough local sales yet" })).toBeInTheDocument();
    expect(screen.getByText(/There are 3 similar pieces so far/)).toBeInTheDocument();
    expect(screen.queryByTestId("price-track")).not.toBeInTheDocument();
    expect(screen.queryByText(/A\$78/)).not.toBeInTheDocument();
  });

  it("never shows a buyer what the seller paid, or a figure that gives it away", () => {
    const { container } = render(<PriceGuide guide={sold} askCents={9500} audience="buyer" />);
    expect(container).not.toHaveTextContent("A$180");
    expect(container).not.toHaveTextContent("per wear");
    expect(container).toHaveTextContent("worn 3 times");
  });
});

describe("resale cards", () => {
  it("names a listing by its title and stays quiet about unshared wear", () => {
    const card = { href: "#a", title: "column gown", askCents: 22000, photoUrl: null, suburb: "norwood", distanceKm: 1.2 };
    const { rerender } = render(<ListingCard {...card} wearCount={null} />);
    expect(screen.getByRole("link", { name: "column gown" })).toHaveAttribute("href", "#a");
    expect(screen.getByText("norwood · about 1 km")).toBeInTheDocument();
    expect(screen.queryByText(/worn/)).not.toBeInTheDocument();
    rerender(<ListingCard {...card} wearCount={0} />);
    expect(screen.getByText("never worn")).toBeInTheDocument();
  });

  it("offers a decision only on an open offer, and one action at a time", () => {
    const onAccept = vi.fn();
    const offer = { amountCents: 8000, askCents: 9500, direction: "received" as const, counterpartName: "maya", onAccept, onDecline: vi.fn() };
    const { rerender } = render(<OfferCard {...offer} state="pending" />);
    fireEvent.click(screen.getByRole("button", { name: "accept" }));
    expect(onAccept).toHaveBeenCalledOnce();

    rerender(<OfferCard {...offer} state="pending" pendingAction="accept" />);
    expect(screen.getByRole("button", { name: "accepting" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "decline" })).toBeDisabled();

    rerender(<OfferCard {...offer} state="declined" />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("never lets a person agree to their own handover", () => {
    const handover = {
      placeName: "outside the library",
      placeSuburb: "norwood",
      at: "2027-01-09T08:00:00Z",
      counterpartName: "maya",
      onAgree: vi.fn(),
      onDecline: vi.fn(),
      onCancel: vi.fn()
    };
    const { rerender } = render(<HandoverCard {...handover} state="proposed" proposedByMe />);
    expect(screen.queryByRole("button", { name: "agree" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "withdraw" })).toBeInTheDocument();

    rerender(<HandoverCard {...handover} state="proposed" proposedByMe={false} />);
    expect(screen.getByRole("button", { name: "agree" })).toBeInTheDocument();
    expect(screen.getByText("6:30 pm")).toBeInTheDocument();
  });

  const meeting = { placeName: "outside the library", placeSuburb: "norwood", at: "2027-01-09T08:00:00Z", counterpartName: "maya" };

  it("says that agreeing reserves the piece only when it is not reserved yet", () => {
    const { rerender } = render(<HandoverCard {...meeting} state="proposed" proposedByMe={false} />);
    expect(screen.getByText(/Agreeing reserves the piece/)).toBeInTheDocument();
    rerender(<HandoverCard {...meeting} state="proposed" proposedByMe={false} alreadyReserved />);
    expect(screen.queryByText(/Agreeing reserves the piece/)).not.toBeInTheDocument();
    expect(screen.getByText(/already reserved/)).toBeInTheDocument();
    rerender(<HandoverCard {...meeting} state="proposed" proposedByMe alreadyReserved />);
    expect(screen.queryByText(/reserved once/)).not.toBeInTheDocument();
    expect(screen.getByText(/stays reserved/)).toBeInTheDocument();
  });

  it("offers another time until somebody confirms", () => {
    const onChangeTime = vi.fn();
    const another = () => screen.queryByRole("button", { name: "suggest another time" });
    const { rerender } = render(<HandoverCard {...meeting} state="agreed" proposedByMe />);
    expect(another()).not.toBeInTheDocument();
    rerender(<HandoverCard {...meeting} state="agreed" proposedByMe onChangeTime={onChangeTime} />);
    fireEvent.click(another()!);
    expect(onChangeTime).toHaveBeenCalledOnce();
    rerender(<HandoverCard {...meeting} state="agreed" proposedByMe confirmedByThem onChangeTime={onChangeTime} />);
    expect(another()).not.toBeInTheDocument();
    rerender(<HandoverCard {...meeting} state="cancelled" proposedByMe onChangeTime={onChangeTime} />);
    expect(another()).not.toBeInTheDocument();
  });
});

describe("MapListPage", () => {
  it("starts with the list on a phone and brings the map in on request", () => {
    render(
      <MapListPage header={null} map={<p>the map</p>} mapLabel="map of pieces" mapNote="Suburb only.">
        <p>the list</p>
      </MapListPage>
    );
    const column = screen.getByText("skip the map and go to the list").parentElement!;
    expect(column).toHaveClass("max-lg:hidden");
    expect(column).toContainElement(screen.getByText("Suburb only."));
    fireEvent.click(screen.getByLabelText("map"));
    expect(column).not.toHaveClass("max-lg:hidden");
    expect(screen.getByText("the list")).toBeInTheDocument();
  });
});

describe("SignedOutState", () => {
  it("returns to the page asked for and uses plain words", () => {
    const { container } = render(<SignedOutState next="/local/threads?open=1" />);
    expect(screen.getByRole("link", { name: "sign in" })).toHaveAttribute("href", "/sign-in?next=%2Flocal%2Fthreads%3Fopen%3D1");
    expect(container).not.toHaveTextContent(/supabase|rls|row level/i);
  });
});

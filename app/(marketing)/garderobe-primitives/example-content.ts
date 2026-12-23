/** Invented content for the catalogue. No person, sale or place detail here is real. */

export const EXAMPLE_PIECES = [
  { title: "bias midi skirt", photoUrl: "/cutouts/piece-bias-skirt.png", askCents: 9500, suburb: "goodwood", distanceKm: 0.9, size: "10", condition: "like new", wearCount: 3 },
  { title: "column gown", photoUrl: "/cutouts/gown-black-front.png", askCents: 22000, suburb: "norwood", distanceKm: 1.2, size: "10", condition: "like new", wearCount: 2 },
  { title: "sheer blouse", photoUrl: "/cutouts/piece-sheer-blouse.png", askCents: 6000, suburb: "unley", distanceKm: 2.6, size: "8", condition: "good", wearCount: 4, status: "reserved" as const },
  { title: "printed midi", photoUrl: "/cutouts/dress-red-floral.png", askCents: 8500, suburb: "croydon", distanceKm: 8.2, size: "12", condition: "good", wearCount: null },
  { title: "wide trouser", photoUrl: "/cutouts/piece-wide-trouser.png", askCents: 7000, suburb: "prospect", distanceKm: 6.4, size: "10", condition: "good", wearCount: 9 },
  { title: "satin slip", photoUrl: "/cutouts/shirt-dress-black.png", askCents: 13000, suburb: "hyde park", distanceKm: 3.1, size: "10", condition: "like new", wearCount: 1 },
  { title: "leather heel", photoUrl: "/cutouts/piece-black-heels.png", askCents: 5500, suburb: "parkside", distanceKm: 1.9, size: "39", condition: "worn", wearCount: 14, centrePhoto: true, status: "sold" as const },
  { title: "cowl tee", photoUrl: "/cutouts/piece-cowl-tee.png", askCents: 2500, suburb: "glenelg", distanceKm: 9.8, size: "8", condition: "good", wearCount: 23 }
];

export const EXAMPLE_GUIDES = {
  sold: {
    basis: "sold" as const,
    low_cents: 7800,
    high_cents: 11000,
    sample_size: 12,
    ask_position: "within" as const,
    reasons: ["The range comes from 12 completed sales for similar pieces.", "7 of the 12 were described as like new."],
    paid_cents: 18000,
    wear_count: 3,
    cost_per_wear_cents: 6000
  },
  asking: {
    basis: "asking" as const,
    low_cents: 6500,
    high_cents: 9000,
    sample_size: 8,
    ask_position: "above" as const,
    reasons: ["The range comes from 8 current asking prices for similar pieces."],
    paid_cents: 18000,
    wear_count: 3,
    cost_per_wear_cents: null
  },
  insufficient: {
    basis: "insufficient" as const,
    low_cents: null,
    high_cents: null,
    sample_size: 3,
    ask_position: null,
    reasons: [],
    paid_cents: null,
    wear_count: null,
    cost_per_wear_cents: null
  }
};

/** Half past six in the evening in Adelaide on Saturday 9 January 2027. */
export const EXAMPLE_MEETING = "2027-01-09T08:00:00Z";

export const CREATE_SOURCES = ["manual", "photo", "product_url", "receipt"] as const;
export type CreateSource = (typeof CREATE_SOURCES)[number];

/** The part of the wardrobe view that lives in the address, so links and reloads restore it. */
export type BrowseUrlState = {
  query: string;
  occasion: string;
  type: string;
  season: string;
  colour: string;
  favouritesOnly: boolean;
  sortBy: string;
  garmentId: string | null;
  isCreateOpen: boolean;
  createSource: CreateSource | null;
};

export function parseBrowseUrl(params: Pick<URLSearchParams, "get">): BrowseUrlState {
  const garmentId = params.get("garment");
  const source = params.get("source");

  return {
    query: params.get("q") ?? "",
    occasion: params.get("occasion") ?? "all",
    type: params.get("type") ?? "all",
    season: params.get("season") ?? "all",
    colour: params.get("colour") ?? "all",
    favouritesOnly: params.get("fav") === "1",
    sortBy: params.get("sort") ?? "newest",
    garmentId,
    isCreateOpen: params.get("create") === "1" && !garmentId,
    createSource: CREATE_SOURCES.find((candidate) => candidate === source) ?? "manual"
  };
}

/** Writes the view into an existing query string. Defaults are left out, others are kept. */
export function writeBrowseUrl(currentQuery: string, state: BrowseUrlState): string {
  const params = new URLSearchParams(currentQuery);
  const isCreateOpen = state.isCreateOpen && !state.garmentId;
  const unlessDefault = (value: string, defaultValue: string) =>
    value !== defaultValue ? value : null;

  const values: Record<string, string | null> = {
    q: state.query.trim() || null,
    occasion: unlessDefault(state.occasion, "all"),
    type: unlessDefault(state.type, "all"),
    season: unlessDefault(state.season, "all"),
    colour: unlessDefault(state.colour, "all"),
    fav: state.favouritesOnly ? "1" : null,
    sort: unlessDefault(state.sortBy, "newest"),
    garment: state.garmentId,
    create: isCreateOpen ? "1" : null,
    source: isCreateOpen ? state.createSource : null
  };

  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }

  return params.toString();
}

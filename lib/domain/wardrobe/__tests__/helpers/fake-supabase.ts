type Row = Record<string, unknown>;
type Operation = "select" | "update" | "insert" | "delete";

type FakeOptions = {
  tables: Record<string, Row[]>;
  /** Return an error message to make one query fail, or null to let it run. */
  failWhen?: (query: { table: string; operation: Operation; values: Row | null }) => string | null;
};

/**
 * A small in-memory stand-in for the Supabase client. It applies filters to real rows, so
 * a test can assert on the resulting state rather than on the order of chained calls.
 */
export function createFakeSupabase({ tables, failWhen }: FakeOptions) {
  const selects: Array<{ table: string; columns: string }> = [];
  const signed: Array<{ bucket: string; paths: string[] }> = [];
  const rpcCalls: Array<{ name: string; args: Row }> = [];
  let signature = 0;

  function from(table: string) {
    const filters: Array<(row: Row) => boolean> = [];
    let operation: Operation = "select";
    let values: Row | null = null;
    let columns = "*";
    let countOnly = false;
    let limit = Infinity;

    const project = (row: Row): Row => {
      const copy = { ...row };
      for (const [, alias, column, key] of columns.matchAll(/(\w+):(\w+)->>(\w+)/g)) {
        copy[alias] = (row[column] as Row | null)?.[key] ?? null;
      }
      return copy;
    };

    const run = (): { data: Row[] | null; count: number | null; error: { message: string } | null } => {
      const message = failWhen?.({ table, operation, values }) ?? null;
      if (message) return { data: null, count: null, error: { message } };

      const matching = (tables[table] ??= []).filter((row) => filters.every((filter) => filter(row)));
      if (operation === "update") matching.forEach((row) => Object.assign(row, structuredClone(values)));
      if (countOnly) return { data: null, count: matching.length, error: null };
      return { data: matching.slice(0, limit).map(project), count: null, error: null };
    };

    const builder = {
      select(selected = "*", options?: { head?: boolean }) {
        columns = selected;
        countOnly = Boolean(options?.head);
        selects.push({ table, columns: selected });
        return builder;
      },
      update(next: Row) {
        operation = "update";
        values = next;
        return builder;
      },
      eq: (column: string, value: unknown) => (filters.push((row) => row[column] === value), builder),
      neq: (column: string, value: unknown) => (filters.push((row) => row[column] !== value), builder),
      is: (column: string, value: unknown) => (filters.push((row) => (row[column] ?? null) === value), builder),
      in: (column: string, list: unknown[]) => (filters.push((row) => list.includes(row[column])), builder),
      not: (column: string, _operator: string, value: unknown) => (
        filters.push((row) => (row[column] ?? null) !== value), builder
      ),
      gte: (column: string, value: string) => (filters.push((row) => String(row[column]) >= value), builder),
      or: () => builder,
      order: () => builder,
      limit(count: number, options?: { referencedTable?: string }) {
        if (!options?.referencedTable) limit = count;
        return builder;
      },
      async maybeSingle() {
        const { data, error } = run();
        if (error) return { data: null, error };
        if ((data?.length ?? 0) > 1) {
          return { data: null, error: { message: "JSON object requested, multiple (or no) rows returned" } };
        }
        return { data: data?.[0] ?? null, error: null };
      },
      async single() {
        const { data, error } = run();
        if (error) return { data: null, error };
        return data?.length === 1
          ? { data: data[0], error: null }
          : { data: null, error: { message: "JSON object requested, multiple (or no) rows returned" } };
      },
      then<T>(resolve: (value: ReturnType<typeof run>) => T, reject?: (reason: unknown) => T) {
        return Promise.resolve().then(run).then(resolve, reject);
      }
    };
    return builder;
  }

  const sign = (bucket: string, path: string) =>
    `https://storage.test/${bucket}/${path}?token=${++signature}`;

  const client = {
    from,
    rpc: async (name: string, args: Row) => {
      rpcCalls.push({ name, args });
      return { data: tables[`rpc:${name}`] ?? [], error: null };
    },
    storage: {
      from: (bucket: string) => ({
        createSignedUrls: async (paths: string[]) => {
          signed.push({ bucket, paths });
          return {
            data: paths.map((path) => ({ path, signedUrl: sign(bucket, path), error: null })),
            error: null
          };
        },
        createSignedUrl: async (path: string) => {
          signed.push({ bucket, paths: [path] });
          return { data: { signedUrl: sign(bucket, path) }, error: null };
        }
      })
    }
  };

  return { client, tables, selects, signed, rpcCalls };
}

export function garmentRow(overrides: Row & { id: string; user_id: string }): Row {
  return {
    title: "Navy blazer",
    description: null,
    brand: null,
    category: "blazer",
    subcategory: null,
    pattern: null,
    material: null,
    size: null,
    fit: null,
    formality_level: null,
    seasonality: [],
    wardrobe_status: "active",
    availability: "wearable",
    archived_at: null,
    archive_reason: null,
    deleted_at: null,
    merged_into_id: null,
    seasonally_stored_at: null,
    let_go_reason: null,
    let_go_added_at: null,
    let_go_estimate_cents: null,
    price_source: null,
    purchase_price: null,
    purchase_currency: null,
    purchase_date: null,
    retailer: null,
    favourite_score: null,
    wear_count: 0,
    last_worn_at: null,
    cost_per_wear: null,
    extraction_metadata_json: {},
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    garment_images: [],
    garment_colours: [],
    garment_3d_assets: [],
    wear_events: [],
    ...overrides
  };
}

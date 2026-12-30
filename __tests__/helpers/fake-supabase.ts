// A small in-memory stand-in for Supabase, for testing API routes. Filters are
// really applied to the rows in `fake.tables`, and every write is recorded.
// It does not apply row level security: that is the database's job.

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string } | null; count?: number };

export const fake = {
  /** The signed-in user, or null for a visitor. */
  user: null as { id: string; email?: string; app_metadata?: { role: string } } | null,
  tables: {} as Record<string, Row[]>,
  writes: [] as Array<{ client: string; table: string; op: string; values: Row }>,
  uploads: [] as string[],
  /** Sign-in metadata changed through the admin API, by user id. */
  metadata: {} as Record<string, unknown>,
  /** Operations that should fail, such as `contact_messages.insert` or `storage.upload`. */
  failing: new Set<string>(),
};

/** The error given by operations in `fake.failing`. Users must never see it. */
export const INTERNAL_ERROR = { message: 'relation "internal_table" does not exist' };

export function resetFake() {
  fake.user = null;
  fake.tables = {};
  fake.writes = [];
  fake.uploads = [];
  fake.metadata = {};
  fake.failing.clear();
}

function from(client: string, table: string) {
  let op = 'select';
  let columns = '*';
  let values: Row = {};
  let countOnly = false;
  let window: [number, number] = [0, Infinity];
  let sortBy: { column: string; ascending: boolean } | null = null;
  const filters: Array<(row: Row) => boolean> = [];

  const pick = (row: Row) =>
    columns === '*'
      ? { ...row }
      : Object.fromEntries(columns.split(',').map((name) => [name.trim(), row[name.trim()]]));

  function run(): { data: Row[]; error: { message: string } | null; count: number } {
    if (fake.failing.has(`${table}.${op}`)) {
      return { data: [], error: INTERNAL_ERROR, count: 0 };
    }
    const rows = (fake.tables[table] ??= []);
    if (op !== 'select') fake.writes.push({ client, table, op, values });
    if (op === 'insert') {
      const row = { id: `${table}-${rows.length + 1}`, ...values };
      rows.push(row);
      return { data: [pick(row)], error: null, count: 1 };
    }
    const matches = rows.filter((row) => filters.every((matchesRow) => matchesRow(row)));
    if (op === 'update') matches.forEach((row) => Object.assign(row, values));
    if (op === 'delete') fake.tables[table] = rows.filter((row) => !matches.includes(row));
    if (sortBy) {
      const { column, ascending } = sortBy;
      matches.sort(
        (a, b) => String(a[column]).localeCompare(String(b[column])) * (ascending ? 1 : -1)
      );
    }
    return {
      data: countOnly ? [] : matches.slice(window[0], window[1] + 1).map(pick),
      error: null,
      count: matches.length,
    };
  }

  const one = (required: boolean) => async (): Promise<Result> => {
    const { data, error } = run();
    if (!error && required && data.length !== 1) {
      return { data: null, error: { message: 'Expected exactly one row.' } };
    }
    return { data: data[0] ?? null, error };
  };

  const query = {
    select(names = '*', options?: { head?: boolean }) {
      columns = names;
      countOnly = Boolean(options?.head);
      return query;
    },
    insert(row: Row) {
      op = 'insert';
      values = row;
      return query;
    },
    update(changes: Row) {
      op = 'update';
      values = changes;
      return query;
    },
    delete() {
      op = 'delete';
      return query;
    },
    eq(column: string, value: unknown) {
      filters.push((row) => row[column] === value);
      return query;
    },
    is(column: string, value: unknown) {
      filters.push((row) => (row[column] ?? null) === value);
      return query;
    },
    gte(column: string, value: string) {
      filters.push((row) => String(row[column]) >= value);
      return query;
    },
    lt(column: string, value: string) {
      filters.push((row) => String(row[column]) < value);
      return query;
    },
    in(column: string, list: unknown[]) {
      filters.push((row) => list.includes(row[column]));
      return query;
    },
    not(column: string, operator: 'is' | 'in', value: string | null) {
      filters.push((row) =>
        operator === 'is'
          ? (row[column] ?? null) !== value
          : !String(value).includes(`"${row[column]}"`)
      );
      return query;
    },
    order(column: string, { ascending = true } = {}) {
      sortBy = { column, ascending };
      return query;
    },
    limit(max: number) {
      window = [0, max - 1];
      return query;
    },
    range(first: number, last: number) {
      window = [first, last];
      return query;
    },
    single: one(true),
    maybeSingle: one(false),
    then: (resolve: (result: Result) => unknown) => resolve(run()),
  };
  return query;
}

/** `client` is recorded with each write: 'user' for a session, or 'service'. */
export function createFakeClient(client: 'user' | 'service') {
  return {
    from: (table: string) => from(client, table),
    auth: {
      getUser: async () => ({ data: { user: fake.user } }),
      getSession: async () => ({ data: { session: null } }),
      admin: {
        updateUserById: async (id: string, changes: { user_metadata: unknown }) => {
          fake.metadata[id] = changes.user_metadata;
          return { error: null };
        },
      },
    },
    storage: {
      from: () => ({
        upload: async (path: string) => {
          if (fake.failing.has('storage.upload')) return { error: INTERNAL_ERROR };
          fake.uploads.push(path);
          return { error: null };
        },
        remove: async () => ({ error: null }),
        getPublicUrl: (path: string) => ({
          data: { publicUrl: `https://files.example.com/${path}` },
        }),
      }),
    },
  };
}

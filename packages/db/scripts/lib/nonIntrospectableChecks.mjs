/** Database effects drizzle-kit pull cannot see; verified by direct SQL. */
/** @typedef {{ label: string, sql: string, predicate: (rows: any[]) => boolean }} NonIntrospectableCheck */
/** @type {NonIntrospectableCheck[]} */
const NON_INTROSPECTABLE_CHECKS = [
  {
    label: "RLS must stay disabled (org scoping is application-level)",
    sql: `select count(*)::int as n from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity`,
    predicate: (rows) => rows[0]?.n === 0,
  },
  {
    label: "table count >= 55",
    sql: `select count(*)::int as n from information_schema.tables where table_schema = 'public'`,
    predicate: (rows) => rows[0]?.n >= 55,
  },
  {
    label: "NodeReviewState enum (NEW, UPDATED)",
    sql: `select enumlabel from pg_enum e join pg_type t on t.oid = e.enumtypid where t.typname = 'NodeReviewState' order by enumlabel`,
    predicate: (rows) =>
      JSON.stringify(rows.map((row) => row.enumlabel)) ===
      JSON.stringify(["NEW", "UPDATED"]),
  },
  {
    label: "row_version triggers present",
    sql: `select count(*)::int as n from pg_trigger where not tgisinternal and tgname ~ '_row_version$'`,
    predicate: (rows) => rows[0]?.n >= 6,
  },
  {
    label: "organization access triggers present",
    sql: `select count(*)::int as n from pg_trigger where not tgisinternal and tgname like 'org_access_%'`,
    predicate: (rows) => rows[0]?.n >= 2,
  },
  {
    label: "WebhookDelivery pending eventId partial index exists",
    sql: `select 1 from pg_indexes where indexname = 'WebhookDelivery_pending_eventId_idx'`,
    predicate: (rows) => rows.length === 1,
  },
  {
    label: "bump_row_version() function exists",
    sql: `select 1 from pg_proc where proname = 'bump_row_version'`,
    predicate: (rows) => rows.length === 1,
  },
  {
    label: "Tag.organizationId is NOT NULL",
    sql: `select is_nullable from information_schema.columns where table_name = 'Tag' and column_name = 'organizationId'`,
    predicate: (rows) => rows[0]?.is_nullable === "NO",
  },
];

/** @param {{ query: (sql: string) => Promise<{ rows: any[] }> }} client @returns {Promise<string[]>} */
export async function checkNonIntrospectableEffects(client) {
  /** @type {string[]} */
  const failures = [];
  for (const check of NON_INTROSPECTABLE_CHECKS) {
    try {
      const { rows } = await client.query(check.sql);
      if (!check.predicate(rows)) failures.push(`${check.label}`);
    } catch (error) {
      failures.push(
        `${check.label}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  return failures;
}

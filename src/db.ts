import { checkDatabase } from "./runtime.ts";
import pg from "pg";
import { mkdirSync } from "node:fs";
export type Query = (
  sql: string,
  params?: unknown[],
) => Promise<pg.QueryResultRow[]>;
export async function connect(
  url = process.env.DATABASE_URL,
  dir = ".local/pg",
) {
  if (url) {
    if (process.env.NODE_ENV === "production") checkDatabase(url);
    const pool = new pg.Pool({
      connectionString: url,
      connectionTimeoutMillis: 5000,
    });
    // pg removes disconnected idle clients. Avoid logging connection details or killing the process.
    pool.on("error", () => console.error("Idle database connection dropped"));
    const query: Query = async (s, p) => (await pool.query(s, p)).rows;
    return {
      query,
      close: () => pool.end(),
      transaction: async (fn: (q: Query) => Promise<void>) => {
        const c = await pool.connect();
        try {
          await c.query("begin");
          await fn(async (s, p) => (await c.query(s, p)).rows);
          await c.query("commit");
        } catch (e) {
          await c.query("rollback");
          throw e;
        } finally {
          c.release();
        }
      },
    };
  }
  if (process.env.NODE_ENV === "production")
    throw Error("DATABASE_URL required");
  if (dir !== "memory://") mkdirSync(dir, { recursive: true });
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite(dir);
  const query: Query = async (s, p) =>
    (await db.query<pg.QueryResultRow>(s, p)).rows;
  return {
    query,
    close: () => db.close(),
    transaction: (fn: (q: Query) => Promise<void>) =>
      db.transaction((t) =>
        fn(async (s, p) => (await t.query<pg.QueryResultRow>(s, p)).rows),
      ),
  };
}
export type Database = Awaited<ReturnType<typeof connect>>;

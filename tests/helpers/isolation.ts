import { randomUUID } from "node:crypto";
import { connect } from "../../src/db.ts";
export async function isolated() {
  // A dedicated schema isolates the networked PostgreSQL suite from existing data.
  const url = process.env.TEST_DATABASE_URL;
  const schema = `test_${randomUUID().replaceAll("-", "")}`;
  const admin = url ? await connect(url) : undefined;
  const scoped = url ? new URL(url) : undefined;
  if (admin && scoped) {
    await admin.query(`CREATE SCHEMA ${schema}`);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
  }
  const db = await connect(scoped?.toString() ?? "", "memory://");
  return {
    db,
    async cleanup() {
      await db.close();
      if (admin) {
        await admin.query(`DROP SCHEMA ${schema} CASCADE`);
        await admin.close();
      }
    },
  };
}

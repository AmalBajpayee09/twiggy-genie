import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { parse } from "csv-parse/sync";
import { unzipSync, strFromU8 } from "fflate";
import { z } from "zod";
import type { Database } from "./db.ts";
export const cities = [
  "Bengaluru",
  "Chennai",
  "Delhi",
  "Hyderabad",
  "Mumbai",
  "Pune",
] as const;
export const diets = z.enum(["veg", "jain", "eggetarian", "nonveg"]);
const tags = z.array(
  z.enum(["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"]),
);
const str = z.string().min(1),
  positive = z.int().positive(),
  rating = z.number().min(0).max(5);
const restaurant = z.strictObject({
  id: str,
  name: str,
  city: z.enum(cities),
  cuisine: str,
  description: str,
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  rating,
  open_hours: str,
  is_open: z.boolean(),
  price_band: positive.max(4),
});
const dish = z.strictObject({
  id: str,
  name: str,
  restaurant_id: str,
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  jain_friendly: z.boolean(),
  spice_level: z.int().min(0).max(5),
  allergens: tags,
  price: positive,
  prep_minutes: positive,
  rating,
});
const catalogueDigest =
  "c05d33d4d9099778d618b759b38c6c995690047e83b50cb12ba56ad35ce5c68f";
export async function archive() {
  const bytes = process.env.DATASET_ZIP
    ? await readFile(process.env.DATASET_ZIP)
    : new Uint8Array(
        await (
          await fetch(
            "https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832421911-twiggy_genie_v1.zip",
            { signal: AbortSignal.timeout(30000) },
          )
        ).arrayBuffer(),
      );
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    catalogueDigest,
    "Unexpected v1 archive",
  );
  return bytes;
}
export async function catalogue() {
  const zip = unzipSync(await archive());
  const file = (name: string) => strFromU8(zip[`twiggy_genie_v1/${name}`]);
  const restaurants = restaurant
    .array()
    .length(120)
    .parse(JSON.parse(file("restaurants.json")));
  const dishes = dish
    .array()
    .length(3000)
    .parse(JSON.parse(file("dishes.json")));
  const intents = z
    .object({
      id: positive,
      text: str,
      profile: z.object({
        budget: positive.optional(),
        diet: diets,
        city: z.enum(cities),
        allergens: tags,
      }),
      expect: z.record(str, z.unknown()),
    })
    .array()
    .length(40)
    .parse(JSON.parse(file("intents.json")));
  assert.equal(new Set(intents.map((i) => i.id)).size, 40);
  for (const city of cities)
    assert.equal(restaurants.filter((r) => r.city === city).length, 20);
  for (const r of restaurants)
    assert.equal(dishes.filter((d) => d.restaurant_id === r.id).length, 25);
  for (const [table, rows] of Object.entries({ restaurants, dishes })) {
    const csv = parse(file(`${table}.csv`), { columns: true }) as Record<
      string,
      string
    >[];
    assert.equal(rows.length, csv.length);
    rows.forEach((row, i) => {
      assert.equal(
        row.id,
        (table === "restaurants" ? "R" : "D") +
          String(i + 1).padStart(table === "restaurants" ? 3 : 4, "0"),
      );
      for (const [k, v] of Object.entries(row))
        if (typeof v === "number") assert.equal(Number(csv[i][k]), v);
        else
          assert.equal(
            csv[i][k],
            Array.isArray(v)
              ? v.join(";")
              : v === true
                ? "True"
                : v === false
                  ? "False"
                  : String(v),
          );
    });
  }
  return { restaurants, dishes, intents };
}
export async function seed(db: Database, reuse = false) {
  const sql = await readFile("schema.sql", "utf8");
  const version = createHash("sha256")
    .update(catalogueDigest)
    .update(sql)
    .digest("hex");
  // Only the production launcher opts in. Explicit seeds always revalidate and upsert.
  if (reuse) {
    const [tables] = await db.query(
      "SELECT to_regclass('catalogue_seed') IS NOT NULL AND to_regclass('restaurants') IS NOT NULL AND to_regclass('dishes') IS NOT NULL AS present",
    );
    if (tables.present) {
      const [row] = await db.query(
        "SELECT EXISTS(SELECT 1 FROM catalogue_seed WHERE version=$1) AND (SELECT count(*) FROM restaurants)=120 AND (SELECT count(*) FROM dishes)=3000 AS ready",
        [version],
      );
      if (row.ready) return false;
    }
  }
  const data = await catalogue();
  await db.transaction(async (q) => {
    for (const stmt of sql.split(";")) if (stmt.trim()) await q(stmt);
    for (const table of ["restaurants", "dishes"] as const) {
      const rows = data[table];
      const updates = Object.keys(rows[0])
        .filter((k) => k !== "id")
        .map((k) => `${k}=excluded.${k}`);
      await q(
        "INSERT INTO " +
          table +
          " SELECT * FROM jsonb_populate_recordset(NULL::" +
          table +
          ",$1::jsonb) ON CONFLICT(id) DO UPDATE SET " +
          updates.join(","),
        [JSON.stringify(rows)],
      );
      assert.equal(
        Number((await q(`SELECT count(*) AS n FROM ${table}`))[0].n),
        rows.length,
      );
    }
    await q(
      "INSERT INTO catalogue_seed (singleton,version) VALUES (true,$1) ON CONFLICT (singleton) DO UPDATE SET version=excluded.version",
      [version],
    );
  });
  return true;
}

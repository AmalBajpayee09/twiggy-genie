import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { catalogue } from "../src/data.ts";
import { withPhotos } from "../web/photos.ts";

test("every menu item resolves to artwork exclusive to its dish", async () => {
  const { dishes } = await catalogue();
  const owners = new Map<string, string>();
  const sheets = new Set<string>();
  for (const {
    item: { name },
    photo,
  } of withPhotos(dishes, (d) => d.name)) {
    assert.ok(photo, name);
    const { sheet, tile } = photo;
    assert.ok(tile >= 0 && tile < 9);
    sheets.add(sheet);
    const key = sheet + tile;
    const base = name.split(" (")[0];
    if (owners.has(key)) assert.equal(owners.get(key), base, name);
    owners.set(key, base);
  }
  for (const sheet of sheets) {
    const bytes = readFileSync(`public/menu/${sheet}.webp`);
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
  }
  const [first, second, unknown] = withPhotos(
    ["Masala Dosa (Combo)", "Masala Dosa (Combo)", "Unknown dish"],
    (n) => n,
  );
  assert.notDeepEqual(first.photo, second.photo);
  assert.equal(unknown.photo, undefined);
});

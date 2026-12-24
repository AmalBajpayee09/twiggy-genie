// Separate diagnostic for the five unmet v1 requests. Never affects evaluate.mjs.
import assert from "node:assert/strict";
import { catalogue } from "../src/data.ts";
import { target } from "./target.mjs";
const { intents, dishes, restaurants } = await catalogue();
const site = process.env.APP_URL ? target(process.env.APP_URL) : null;
async function post(path, body, token) {
  const r = await fetch(site + "/api/" + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90000),
    redirect: "error",
  });
  assert.ok(r.ok, path + " HTTP " + r.status);
  return r;
}
for (const id of [5, 15, 20, 29, 34]) {
  const { profile, text } = intents.find((x) => x.id === id);
  const local = restaurants.filter((r) => r.city === profile.city && r.is_open);
  const byId = new Map(local.map((r) => [r.id, r]));
  const menu = dishes.filter((d) => byId.has(d.restaurant_id));
  const wanted = /dessert/.test(text)
    ? (d) =>
        /dessert/i.test(byId.get(d.restaurant_id).cuisine) ||
        /rasmalai|gulab jamun|brownie|custard|chikki/i.test(d.name)
    : (d) => /biryani/i.test(d.name);
  const matches = menu.filter(wanted);
  const eligible = menu.filter(
    (d) =>
      (profile.diet === "nonveg" || d.veg_type === "veg") &&
      !d.allergens.some((a) => profile.allergens.includes(a)),
  );
  const floor = Math.min(...eligible.map((d) => d.price));
  console.log(
    id,
    profile.city,
    local.length,
    "open kitchens,",
    matches.length,
    "category matches, minimum eligible unit INR",
    floor,
  );
  assert.equal(
    matches.length,
    0,
    "Catalogue changed. Re-evaluate exact fulfilment.",
  );
  if (!site) continue;
  const { token } = await (
    await post("eval/token", { budget: 1000, ...profile })
  ).json();
  async function turn(text) {
    const raw = await (await post("genie", { text }, token)).text();
    const events = raw
      .trim()
      .split("\n\n")
      .map((block) => {
        const [name, data] = block.split("\n");
        return [name.slice(7), JSON.parse(data.slice(6))];
      });
    const result = Object.fromEntries(events);
    assert.ok(result.done && !result.order && !result.challenge);
    assert.ok(!events.some(([k, v]) => k === "tool" && v === "place_order"));
    return result;
  }
  try {
    const original = await turn(text);
    assert.ok(!original.preview && !original.choices);
    assert.equal(
      (await (await post("commerce/view_cart", {}, token)).json()).total,
      0,
    );
    const count = id === 5 ? 4 : /for two/.test(text) ? 2 : 1;
    const cap = id === 34 ? 200 : id === 20 ? 150 : (profile.budget ?? 1000);
    if (id === 34) assert.ok(!original.alternative);
    else assert.equal(original.alternative, count);
    const opt = await turn(
      id === 34 ? "Show alternatives under 200" : "Show alternatives",
    );
    assert.ok(opt.choices?.length && !opt.preview);
    for (const d of opt.choices)
      assert.ok(
        eligible.some((e) => e.id === d.id && e.price === d.price) &&
          count * d.price <= cap,
      );
    if (count === 2) assert.match(opt.choices[0].name, /chicken/i);
    const { preview } = await turn("Add the first");
    assert.equal(preview.items.length, 1);
    assert.equal(preview.items[0].id, opt.choices[0].id);
    assert.equal(preview.items[0].quantity, count);
    assert.equal(preview.total, opt.choices[0].price * count);
    console.log(
      id,
      original.done.provider,
      "revised request only",
      count,
      preview.items[0].name,
      preview.total,
      "awaiting confirmation",
    );
  } finally {
    await post("commerce/clear_cart", {}, token);
    await post("auth/logout", {}, token);
  }
}

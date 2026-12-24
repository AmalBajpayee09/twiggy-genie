// Explicit opt-in. Creates one synthetic order and waits for simulated delivery.
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { target } from "./target.mjs";
const origin = target(process.env.APP_URL ?? "http://127.0.0.1:4174");
let token;
async function api(path, body, method = body ? "POST" : "GET") {
  const response = await fetch(origin + "/api/" + path, {
    method,
    redirect: "error",
    signal: AbortSignal.timeout(70000),
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  assert.ok(response.ok, path + " " + response.status);
  if (response.status === 204) return;
  if (path !== "genie" || method !== "POST") return response.json();
  const value = { tools: [], reply: "" };
  for (const block of (await response.text()).trim().split("\n\n")) {
    const [key, data] = block.split("\n"),
      name = key.slice(7),
      v = JSON.parse(data.slice(6));
    if (name === "tool") value.tools.push(v);
    else if (name === "delta") value.reply += v;
    else value[name] = v;
  }
  assert.ok(value.done && !value.failure);
  console.log(
    body.text,
    value.done.provider,
    value.tools.join(", "),
    value.reply.slice(0, 115),
  );
  return value;
}
const say = (text, more = {}) => api("genie", { text, ...more });
token = (
  await api("eval/token", {
    city: "Bengaluru",
    diet: "veg",
    budget: 1000,
    allergens: ["peanut"],
  })
).token;
try {
  const a = await say("Suggest a spicy dosa under ₹900, no peanuts.");
  assert.ok(
    a.done.streamed &&
      a.tools.includes("search_restaurants") &&
      a.choices.length,
  );
  assert.ok(
    a.choices.every(
      (d) =>
        d.veg_type === "veg" &&
        !d.allergens.includes("peanut") &&
        d.spice_level >= 4 &&
        /dosa/i.test(d.name),
    ),
  );
  const first = await say("Add the first");
  assert.equal(first.preview.items[0].id, a.choices[0].id);
  const edit = await say(
    "Actually, make that two, but keep the combined total under 900",
  );
  assert.equal(edit.preview.items[0].quantity, 2);
  assert.ok(edit.preview.total <= 900 && !edit.order);
  const conflict = await say("Order chicken biryani");
  assert.match(conflict.reply, /diet/i);
  assert.ok(!conflict.order && !conflict.tools.includes("add_to_cart"));
  const preview = (await say("checkout")).preview;
  assert.equal(preview.total, edit.preview.total);
  const proof = { confirmation_id: preview.confirmation_id };
  const heard = await say("हाँ", { dictated: true, proof });
  assert.ok(!heard.order && !heard.tools.includes("place_order"));
  const order = (await say("Yes", { proof })).order;
  assert.equal(order.status, "PLACED");
  const start = Date.now();
  assert.equal((await api("genie")).memory.count, 0);
  const voice = await say("Bhai kuch spicy khana suggest kar 250 ke andar");
  assert.ok(
    voice.choices.length &&
      voice.choices.every((d) => d.price <= 250 && d.spice_level >= 4),
  );
  const rec = await say("Recommend something");
  assert.match(rec.reply, /late night|breakfast|lunch|dinner|snack/);
  console.log("Weather label", /Open-Meteo|MET Norway/.test(rec.reply));
  await wait(Math.max(0, 122000 - (Date.now() - start)));
  const { memory } = await api("genie");
  assert.equal(memory.dish_id, order.receipt.items[0].id);
  const usual = await say("suggest my usual");
  assert.equal(usual.choices[0].id, memory.dish_id);
  assert.equal(
    (await api("memory", { enabled: true, reset: true }, "PUT")).count,
    0,
  );
  console.log("Automated rehearsal passed");
} finally {
  await api("auth/logout", {});
}

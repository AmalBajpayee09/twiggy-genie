import assert from "node:assert/strict";
import { target } from "./target.mjs";
const site = target(process.env.APP_URL ?? "http://127.0.0.1:4174");
const signal = AbortSignal.timeout(180000);
async function request(path, body, token) {
  const response = await fetch(site + path, {
    signal,
    redirect: "error",
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  assert.ok(response.ok, path + " HTTP " + response.status);
  return response;
}
const { token } = await (
  await request("/api/eval/token", {
    city: "Bengaluru",
    diet: "veg",
    allergens: ["peanut"],
    budget: 1000,
  })
).json();
assert.ok(token);
const call = async (name, args = {}) =>
  (await request("/api/commerce/" + name, args, token)).json();
await call("add_to_cart", { dish_id: "D0001" });
const preview = await call("preview_order");
assert.equal(preview.total, 343);
const { order_id } = await call("place_order", {
  confirmation_id: preview.confirmation_id,
});
assert.ok(order_id);
const expected = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];
const start = Date.now();
let index = 0,
  reconnected = false;
while (index < expected.length) {
  const stream = await request("/api/live", undefined, token);
  let pending = "";
  for await (const chunk of stream.body.pipeThrough(new TextDecoderStream())) {
    pending += chunk;
    const frames = pending.split("\n\n");
    pending = frames.pop();
    for (const frame of frames) {
      if (!frame.startsWith("event: orders\n")) continue;
      const orders = JSON.parse(frame.split("data: ")[1]);
      const order = orders.find((o) => o.order_id === order_id);
      assert.ok(order);
      if (index && order.status === expected[index - 1]) continue;
      assert.equal(order.status, expected[index++]);
      console.log(order.status, Date.now() - start, "ms");
    }
    // Reconnect once to check that the existing order survives a dropped stream.
    if (index === expected.length || (index === 2 && !reconnected)) {
      reconnected = true;
      break;
    }
  }
  assert.ok(index >= 2, "Stream closed before acceptance");
}
assert.equal((await call("track_order", { order_id })).status, "DELIVERED");

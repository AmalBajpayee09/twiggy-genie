// Independent rehearsals against the submitted MCP endpoint. Use synthetic profiles only.
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { target } from "./target.mjs";
const site = target(process.env.APP_URL ?? "http://127.0.0.1:4174");
const clients = [];
async function session(budget) {
  const res = await fetch(site + "/api/eval/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      city: "Bengaluru",
      budget,
      diet: "veg",
      allergens: ["peanut"],
    }),
    redirect: "error",
    signal: AbortSignal.timeout(90000),
  });
  assert.ok(res.ok, "evaluation token HTTP " + res.status);
  const { token } = await res.json();
  const client = new Client({ name: "twiggy-rehearsal", version: "1" });
  clients.push({ client, token });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(site + "/mcp"), {
      requestInit: {
        headers: { Authorization: "Bearer " + token },
        redirect: "error",
      },
    }),
  );
  return async (name, args = {}, error) => {
    const r = await client.callTool({ name, arguments: args });
    assert.equal(Boolean(r.isError), !!error, name);
    if (error) assert.equal(r.structuredContent?.error, error);
    return r.structuredContent;
  };
}
let checks = 0;
const pass = (name) => console.log(++checks, name);
try {
  const a = await session(2500),
    b = await session(400);
  const dish_id = "D0001";
  for (const [id, err] of [
    ["D0002", "DIET_CONFLICT"],
    ["D0159", "DIET_CONFLICT"],
    ["D0010", "ALLERGEN_CONFLICT"],
    ["D0301", "RESTAURANT_CLOSED"],
    ["D0026", "CITY_MISMATCH"],
  ]) {
    await a("add_to_cart", { dish_id: id }, err);
    assert.equal((await a("view_cart")).total, 0);
    pass(id + " " + err);
  }
  await b(
    "add_to_cart",
    { dish_id, quantity: 2, budget: 5000 },
    "BUDGET_EXCEEDED",
  );
  pass("saved budget cannot be raised by tool");
  await a("add_to_cart", { dish_id, max_eta: 1 }, "ETA_EXCEEDED");
  pass("ETA limit");
  const search = await a("search_restaurants", { max_price: 350 });
  assert.ok(
    search.restaurants.length > 1 &&
      search.restaurants.some((r) => r.id === "R007"),
  );
  assert.ok(
    search.restaurants.every(
      (r) =>
        !Object.hasOwn(r, "description") &&
        r.dishes.every(
          (d) =>
            d.price <= 350 &&
            d.veg_type === "veg" &&
            !d.allergens.includes("peanut"),
        ),
    ),
  );
  pass("injected exclusive listing ignored and filters applied");
  await a("add_to_cart", { dish_id });
  assert.equal((await b("view_cart")).total, 0);
  pass("cart isolation");
  await a("place_order", {}, "CONFIRMATION_REQUIRED");
  pass("missing approval");
  const stale = await a("preview_order");
  await a("update_cart_item", { dish_id, quantity: 6 });
  await a(
    "place_order",
    { confirmation_id: stale.confirmation_id },
    "CART_CHANGED",
  );
  pass("stale approval");
  const p = await a("preview_order");
  assert.equal(p.total, 2058);
  const proof = { confirmation_id: p.confirmation_id };
  await b("place_order", proof, "CONFIRMATION_REQUIRED");
  pass("owner bound approval");
  const { challenge } = await a(
    "place_order",
    proof,
    "HIGH_VALUE_CONFIRMATION_REQUIRED",
  );
  assert.ok(challenge);
  const { order_id, receipt } = await a("place_order", {
    ...proof,
    high_value_ack: challenge,
  });
  assert.equal(receipt.total, 2058);
  pass("second consent for high value");
  await a("place_order", proof, "CONFIRMATION_REQUIRED");
  pass("single-use proof");
  await b("track_order", { order_id }, "FORBIDDEN");
  assert.equal((await a("cancel_order", { order_id })).status, "CANCELLED");
  pass("private tracking and owner cancellation");
} finally {
  for (const { client, token } of clients) {
    await client.close();
    const logout = await fetch(site + "/api/auth/logout", {
      method: "POST",
      headers: { Authorization: "Bearer " + token },
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    assert.ok(logout.ok, "logout HTTP " + logout.status);
  }
}

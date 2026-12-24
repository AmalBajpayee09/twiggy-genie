import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { target } from "./target.mjs";
const site = target(process.env.APP_URL ?? "http://127.0.0.1:4174");
async function get(path, body, token) {
  const res = await fetch(site + path, {
    redirect: "error",
    signal: AbortSignal.timeout(90000),
    method: body ? "POST" : "GET",
    headers: {
      "content-type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  assert.ok(res.ok, path + " failed with " + res.status);
  return res;
}
assert.equal((await (await get("/health")).json()).ok, true);
assert.match(await (await get("/")).text(), /Twiggy Genie/);
const { token } = await (
  await get("/api/eval/token", {
    city: "Bengaluru",
    diet: "veg",
    allergens: ["peanut"],
    budget: 1000,
  })
).json();
assert.ok(token);
const client = new Client({ name: "twiggy-acceptance", version: "1" });
await client.connect(
  new StreamableHTTPClientTransport(new URL(site + "/mcp"), {
    requestInit: {
      headers: { Authorization: "Bearer " + token },
      redirect: "error",
    },
  }),
);
try {
  const { tools } = await client.listTools();
  assert.equal(tools.length, 10);
  async function call(name, args = {}, fail = false) {
    const r = await client.callTool({ name, arguments: args });
    assert.equal(Boolean(r.isError), fail, name);
    return r.structuredContent;
  }
  const results = await call("search_restaurants", { query: "Dosa" });
  assert.ok(results.restaurants.length);
  const menu = await call("get_menu", { restaurant_id: "R001" });
  const dish_id = "D0001";
  assert.ok(menu.dishes.some((d) => d.id === dish_id));
  await call("add_to_cart", { dish_id });
  await call("update_cart_item", { dish_id, quantity: 2 });
  assert.equal((await call("view_cart")).total, 686);
  assert.equal(
    (await call("place_order", {}, true)).error,
    "CONFIRMATION_REQUIRED",
  );
  const p = await call("preview_order");
  assert.equal(p.total, 686);
  const proof = { confirmation_id: p.confirmation_id };
  const { order_id } = await call("place_order", proof);
  await call("place_order", proof, true);
  assert.ok((await call("track_order", { order_id })).status);
  assert.equal((await call("cancel_order", { order_id })).status, "CANCELLED");
  await call("clear_cart");
  console.log(
    "10 MCP tools, required confirmation, replay rejection and cancellation passed",
  );
  const res = await get(
    "/api/genie",
    { text: "Suggest a spicy dosa under ₹400" },
    token,
  );
  assert.match(res.headers.get("content-type"), /text\/event-stream/);
  // Reverse proxies may consume X-Accel-Buffering before forwarding SSE.
  const buffering = res.headers.get("x-accel-buffering");
  if (buffering !== null || site.startsWith("http:"))
    assert.equal(buffering, "no");
  assert.match(res.headers.get("cache-control") ?? "", /\bno-transform\b/i);
  let buf = "",
    chunks = 0;
  const decoder = new TextDecoder();
  for await (const data of res.body) {
    chunks++;
    buf += decoder.decode(data, { stream: true });
  }
  assert.match(buf, /event: choices/);
  assert.match(buf, /event: tool\ndata: "search_restaurants"/);
  const done = JSON.parse(buf.match(/event: done\ndata: (.*)/)[1]);
  console.log("SSE", chunks, "chunks", done);
  if (process.env.EXPECT_PROVIDER)
    assert.equal(done.provider, process.env.EXPECT_PROVIDER);
  assert.ok(chunks > 1, "Response buffered");
  assert.ok(
    done.streamed && ["local", "groq", "smol"].includes(done.provider),
    "Live model unavailable",
  );
} finally {
  await client.close();
}

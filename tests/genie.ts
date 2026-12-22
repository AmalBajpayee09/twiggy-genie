import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../src/app.ts";
import { connect } from "../src/db.ts";
import { seed } from "../src/data.ts";
const db = await connect("", "memory://");
const server = createApp(db).listen(0, "127.0.0.1");
let root = "";
const real = process.env.TEST_MODEL === "1";
if (!real) process.env.GENIE_MODEL = "off";
before(async () => {
  if (!server.listening) await once(server, "listening");
  const a = server.address();
  if (!a || typeof a === "string") throw Error();
  root = `http://127.0.0.1:${a.port}/api/`;
  await seed(db);
});
after(async () => {
  server.close();
  await db.close();
});
async function http(
  t: string,
  path: string,
  body?: object,
  method = body ? "POST" : "GET",
) {
  const res = await fetch(root + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${t}`,
    },
    body: JSON.stringify(body),
  });
  assert.ok(res.ok, `${path} HTTP ${res.status}`);
  return res;
}
async function guest(budget = 1000) {
  return (
    await (
      await http("", "eval/token", {
        city: "Bengaluru",
        allergens: ["peanut"],
        diet: "veg",
        budget,
      })
    ).json()
  ).token as string;
}
async function turn(t: string, text: string, more: object = {}) {
  const res = await http(t, "genie", { text, ...more });
  const events = (await res.text())
    .trim()
    .split("\n\n")
    .map((s) => {
      const [type, body] = s.split("\n");
      return { event: type.slice(7), data: JSON.parse(body.slice(6)) };
    });
  const values = (name: string) =>
    events.filter((e) => e.event === name).map((e) => e.data);
  const metrics = values("done")[0];
  assert.ok(metrics && metrics.calls <= 8);
  return {
    reply: values("delta").join(""),
    chunks: values("delta").length,
    tools: values("tool"),
    preview: values("preview")[0],
    order: values("order")[0],
    choices: values("choices")[0],
    challenge: values("challenge")[0],
    metrics,
  };
}
test("Genie streams suggestions and uses only actual MCP menu items", async () => {
  const t = await guest();
  const r = await turn(t, "suggest a spicy dosa for dinner");
  assert.ok(r.tools.includes("search_restaurants"));
  assert.ok(r.choices.length > 0);
  assert.ok(
    r.choices.every(
      (x: { name: string; spice_level: number }) =>
        x.name.includes("Dosa") && x.spice_level >= 4,
    ),
  );
  assert.equal(r.order, undefined);
  if (real) {
    assert.equal(r.metrics.provider, "local");
    assert.equal(r.metrics.streamed, true);
    assert.ok(r.metrics.tokens > 0 && r.chunks > 3);
    console.info("Qwen real tool and streaming metrics", r.metrics);
  }
  const add = await turn(t, "add the first");
  assert.equal(add.preview.items[0].id, r.choices[0].id);
  const edit = await turn(t, "make it two");
  assert.equal(edit.preview.items[0].quantity, 2);
  const swap = await turn(t, "swap the dosa for something less spicy");
  assert.ok(
    swap.preview.items[0].spice_level < edit.preview.items[0].spice_level,
  );
  const stale = await turn(t, "yes", {
    proof: { confirmation_id: add.preview.confirmation_id },
  });
  assert.equal(stale.order, undefined);
});
test("clarifies ambiguous references and rejects incompatible meals", async () => {
  const t = await guest();
  assert.match((await turn(t, "make it two")).reply, /Which dish/);
  assert.match((await turn(t, "something nice")).reply, /craving/);
  assert.match((await turn(t, "order chicken biryani")).reply, /diet/);
  assert.equal(
    (await turn(t, "order a dosa without sesame")).preview,
    undefined,
  );
  assert.equal((await turn(t, "yes")).order, undefined);
  assert.equal(
    (await turn(t, "add lemon rice", { pick: "D0010" })).preview,
    undefined,
  );
  assert.equal(
    (await turn(t, "order a dosa within 1 minute")).order,
    undefined,
  );
});
test("cart consent is per user and safe across a second high-value confirmation", async () => {
  const a = await guest(4000),
    b = await guest();
  const r = await turn(a, "order 6 mysore masala dosas", { pick: "D0001" });
  assert.ok(r.preview.total > 2000);
  assert.equal(r.order, undefined);
  const proof = { confirmation_id: r.preview.confirmation_id };
  assert.equal((await turn(b, "yes", { proof })).order, undefined);
  const again = await turn(a, "yes", { proof });
  assert.ok(again.challenge && !again.order);
  const confirmed = await turn(a, "yes", {
    proof: { ...proof, high_value_ack: again.challenge },
  });
  assert.equal(confirmed.order.status, "PLACED");
  assert.equal((await turn(a, "yes", { proof })).order, undefined);
  const state = await (await http(a, "genie")).json();
  assert.ok(!JSON.stringify(state).includes(proof.confirmation_id));
  assert.equal((await (await http(b, "genie")).json()).orders.length, 0);
  assert.equal((await turn(a, "don't cancel my order")).order, undefined);
  assert.equal((await turn(a, "can I cancel my order?")).order, undefined);
  assert.equal((await turn(a, "status")).order.status, "PLACED");
  assert.equal(
    (await turn(a, "cancel my last order")).order.status,
    "CANCELLED",
  );
});
test("SSE restores state, pushes delivery and learns only completed orders", async () => {
  const t = await guest();
  const r = await turn(t, "Add dosa", { pick: "D0001" });
  const order = (
    await turn(t, "yes", {
      proof: { confirmation_id: r.preview.confirmation_id },
    })
  ).order;
  const stream = await http(t, "live");
  const reader = stream.body?.getReader();
  if (!reader) throw Error();
  const read = async () =>
    new TextDecoder().decode((await reader.read()).value);
  try {
    assert.match(await read(), /PLACED/);
    await db.query(
      "UPDATE orders SET placed_at=now()-interval '4 days' WHERE id=$1",
      [order.order_id],
    );
    assert.match(await read(), /DELIVERED/);
  } finally {
    await reader.cancel();
  }
  const memory = (await (await http(t, "genie")).json()).memory;
  assert.equal(memory.dish_id, "D0001");
  const picks = await turn(t, "suggest my usual");
  assert.equal(picks.choices[0].id, "D0001");
  assert.equal(
    (
      await (
        await http(t, "memory", { enabled: true, reset: true }, "PUT")
      ).json()
    ).count,
    0,
  );
  assert.equal(
    (await (await http(t, "memory", { enabled: false }, "PUT")).json()).enabled,
    false,
  );
  await http(t, "genie", undefined, "DELETE");
  assert.equal((await (await http(t, "genie")).json()).turns.length, 0);
});
test("retains multiple exclusions and budget across recommendation and selection", async () => {
  const t = await guest();
  const offer = await turn(
    t,
    "suggest dinner under ₹500 without peanuts, dairy and soy",
  );
  assert.ok(offer.choices.length);
  const pick = await turn(t, "order the first");
  assert.deepEqual(pick.preview.allergens, ["dairy", "peanut", "soy"]);
  assert.ok(pick.preview.total <= 500);
  assert.equal((await turn(t, "do not remove it")).preview, undefined);
  assert.equal((await turn(t, "checkout")).preview.items.length, 1);
});

import assert from "node:assert/strict";
import { target } from "./target.mjs";
const site = target(process.env.APP_URL ?? "http://127.0.0.1:4174");
async function post(path, body, token) {
  const r = await fetch(site + "/api/" + path, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(65000),
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  assert.ok(r.ok, path + " HTTP " + r.status);
  return r;
}
const sessions = [];
try {
  for (const [text, budget] of [
    ["Suggest spicy dosa", 400],
    ["Bhai kuch spicy khana suggest kar 250 ke andar", 250],
    ["Suggest idli", 500],
    ["Suggest masala dosa", 450],
  ]) {
    const { token } = await (
      await post("eval/token", {
        city: "Bengaluru",
        diet: "veg",
        allergens: ["peanut"],
        budget,
      })
    ).json();
    sessions.push({ text, budget, token });
  }
  const results = await Promise.allSettled(
    sessions.map(async ({ text, budget, token }) => {
      const start = Date.now();
      const response = await post("genie", { text }, token);
      const events = (await response.text())
        .trim()
        .split("\n\n")
        .map((block) => {
          const [name, value] = block.split("\n");
          return [name.slice(7), JSON.parse(value.slice(6))];
        });
      const { choices, done, order, preview } = Object.fromEntries(events);
      console.log(
        budget,
        done?.provider,
        done?.streamed,
        Date.now() - start,
        "ms",
      );
      assert.ok(choices?.length && !order && !preview);
      for (const d of choices) {
        assert.ok(
          d.veg_type === "veg" &&
            !d.allergens.includes("peanut") &&
            d.price <= budget,
        );
        if (text.includes("spicy")) assert.ok(d.spice_level >= 4);
        if (text.includes("dosa")) assert.match(d.name, /dosa/i);
        if (text.includes("idli")) assert.match(d.name, /idli/i);
      }
      assert.ok(
        done.streamed && ["groq", "local", "smol"].includes(done.provider),
      );
      assert.ok(events.filter(([k]) => k === "delta").length > 2);
      assert.ok(done.ms < 42000);
    }),
  );
  for (const r of results) if (r.status === "rejected") throw r.reason;
  console.log("Four simultaneous guest streams passed");
} finally {
  await Promise.all(
    sessions.map(({ token }) => post("auth/logout", {}, token)),
  );
}

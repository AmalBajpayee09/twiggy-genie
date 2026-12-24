// Synthetic upstream failures only. Every backup token comes from the pinned model.
import assert from "node:assert/strict";
import { prepare, start } from "./backup.mjs";
import { plan, narrate } from "../dist/src/model.js";
await prepare();
const stop = await start();
const original = globalThis.fetch;
process.env.GENIE_MODEL = "groq";
process.env.SMOL_ENABLED = "1";
process.env.GROQ_API_KEY = "unused-test-value";
const dish = {
  name: "Masala Dosa",
  price: 120,
  eta_minutes: 25,
  spice_level: 4,
};
const signal = AbortSignal.timeout(60000);
let remote = 0,
  local = 0;
try {
  for (const mode of [
    "timeout",
    "invalid tool",
    "partial",
    "429",
    "cooldown",
  ]) {
    const usage = { provider: "rules", tokens: 0, streamed: false };
    globalThis.fetch = async (url, init) => {
      if (String(url).startsWith("http://127.0.0.1:8492/")) {
        local++;
        assert.ok(!new Headers(init.headers).has("authorization"));
        return original(url, init);
      }
      assert.equal(
        String(url),
        "https://api.groq.com/openai/v1/chat/completions",
      );
      remote++;
      if (mode === "timeout") throw new DOMException("timeout", "TimeoutError");
      if (mode === "invalid tool")
        return Response.json({
          choices: [
            {
              message: {
                tool_calls: [
                  { function: { name: "place_order", arguments: "{}" } },
                ],
              },
            },
          ],
        });
      if (mode === "partial")
        return new Response(
          'data: {"choices":[{"delta":{"content":"My pick is "}}]}\n\n',
        );
      return new Response(null, {
        status: 429,
        headers: { "retry-after": "120" },
      });
    };
    const before = remote;
    if (mode === "partial") usage.provider = "groq";
    else {
      const args = await plan("Suggest dosa", usage, signal);
      assert.ok(args && ["dosa", ""].includes(args.query));
    }
    const tokens = [];
    await narrate(dish, usage, signal, (t) => tokens.push(t));
    assert.equal(usage.provider, "smol");
    assert.ok(usage.tokens > 0 && usage.streamed && tokens.length > 1);
    assert.match(
      tokens.join(""),
      /^(My pick is |I’d try |Take a look at )Masala Dosa (at|for) ₹120/,
    );
    assert.equal(remote - before, mode === "cooldown" ? 0 : 1);
    console.log(mode, usage.provider, tokens.length, "deltas");
  }
  const abort = AbortSignal.abort();
  const count = local;
  await plan("dosa", { provider: "rules", tokens: 0, streamed: false }, abort);
  assert.equal(count, local);
} finally {
  globalThis.fetch = original;
  stop();
}

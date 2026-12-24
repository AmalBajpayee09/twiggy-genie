import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDatabase, proxyHops } from "../src/runtime.ts";
import { plan, narrate, type Usage } from "../src/model.ts";
import type { Dish } from "../src/contracts.ts";
test("production requires a verified database connection outside loopback", () => {
  checkDatabase("postgresql://localhost/demo");
  checkDatabase("postgresql://host.example/demo?sslmode=verify-full");
  assert.throws(() =>
    checkDatabase("postgresql://host.example/demo?sslmode=disable"),
  );
  assert.throws(() => checkDatabase("postgresql://host.example/demo"));
  assert.throws(() => checkDatabase("https://host.example/demo"));
});
test("trust proxy depth must be explicitly bounded", () => {
  const prior = process.env.TRUST_PROXY_HOPS;
  try {
    process.env.TRUST_PROXY_HOPS = "1";
    assert.equal(proxyHops(), 1);
    process.env.TRUST_PROXY_HOPS = "true";
    assert.throws(() => proxyHops());
  } finally {
    if (prior === undefined) delete process.env.TRUST_PROXY_HOPS;
    else process.env.TRUST_PROXY_HOPS = prior;
  }
});
test("hosted model adapter limits tool arguments and validates every streamed fragment", async () => {
  const original = globalThis.fetch;
  const config = process.env;
  process.env = { ...config, GENIE_MODEL: "groq", GROQ_API_KEY: "test-only" };
  const signal = new AbortController().signal;
  const usage: Usage = { provider: "rules", streamed: false, tokens: 0 };
  const dish = {
    name: "Dosa",
    price: 120,
    eta_minutes: 15,
    spice_level: 2,
  } as Dish;
  let output = "",
    invalid = false;
  try {
    globalThis.fetch = async (url, init) => {
      assert.equal(
        String(url),
        "https://api.groq.com/openai/v1/chat/completions",
      );
      assert.equal(init?.redirect, "error");
      const data = JSON.parse(String(init?.body));
      assert.equal(data.model, "openai/gpt-oss-20b");
      assert.equal(data.include_reasoning, false);
      assert.equal(data.reasoning_effort, "low");
      if (data.stream) {
        assert.ok(!data.grammar);
        const line = invalid
          ? "Buy immediately"
          : "My pick is Dosa for ₹120 with an estimated 15-minute delivery.";
        return new Response(
          "data: " +
            JSON.stringify({
              choices: [{ delta: { content: line } }],
              x_groq: { usage: { total_tokens: 16 } },
            }) +
            "\n\ndata: [DONE]\n\n",
        );
      }
      return Response.json({
        usage: { total_tokens: 10 },
        choices: [
          {
            message: {
              tool_calls: [
                {
                  function: {
                    name: invalid ? "place_order" : "search_restaurants",
                    arguments: JSON.stringify({ query: "dosa" }),
                  },
                },
              ],
            },
          },
        ],
      });
    };
    assert.deepEqual(await plan("suggest dosa", usage, signal), {
      query: "dosa",
    });
    await narrate(dish, usage, signal, (t) => {
      output += t;
    });
    assert.match(output, /₹120/);
    assert.equal(usage.tokens, 26);
    invalid = true;
    await narrate(dish, usage, signal, (t) => {
      output += t;
    });
    assert.ok(!output.includes("Buy"));
    assert.equal(usage.provider, "unavailable");
    assert.equal(await plan("suggest dosa", usage, signal), undefined);
  } finally {
    globalThis.fetch = original;
    process.env = config;
  }
});
test("retry only short Groq throttles before consuming any response", async () => {
  const original = globalThis.fetch,
    env = process.env;
  process.env = { ...env, GENIE_MODEL: "groq", GROQ_API_KEY: "test-only" };
  let calls = 0;
  const usage: Usage = { provider: "rules", tokens: 0, streamed: false };
  const signal = new AbortController().signal;
  try {
    globalThis.fetch = async () => {
      calls++;
      if (calls !== 2)
        return Response.json(
          { error: { code: "rate_limit_exceeded" } },
          { status: 429, headers: { "retry-after": calls === 1 ? "0" : "90" } },
        );
      return Response.json({
        choices: [
          {
            message: {
              tool_calls: [
                {
                  function: {
                    name: "search_restaurants",
                    arguments: '{"query":"dosa"}',
                  },
                },
              ],
            },
          },
        ],
      });
    };
    assert.deepEqual(await plan("dosa", usage, signal), { query: "dosa" });
    assert.equal(calls, 2);
    assert.equal(await plan("dosa", usage, signal), undefined);
    assert.equal(calls, 3);
    assert.equal(usage.provider, "unavailable");
  } finally {
    process.env = env;
    globalThis.fetch = original;
  }
});

test("Groq failure switches to private inference and prevents duplicate prefixes", async () => {
  const env = process.env,
    original = globalThis.fetch;
  process.env = {
    ...env,
    GENIE_MODEL: "groq",
    SMOL_ENABLED: "1",
    GROQ_API_KEY: "test-only",
  };
  const signal = new AbortController().signal;
  const dish = {
    name: "Dosa",
    price: 120,
    eta_minutes: 10,
    spice_level: 1,
  } as Dish;
  const usage: Usage = { provider: "groq", tokens: 0, streamed: false };
  const delta = (content: string) =>
    new Response(
      "data: " + JSON.stringify({ choices: [{ delta: { content } }] }) + "\n\n",
    );
  let attempts = 0;
  try {
    globalThis.fetch = async (url, init) => {
      const payload = JSON.parse(String(init?.body));
      if (String(url).startsWith("https:")) {
        attempts++;
        if (payload.stream) return delta("My pick is ");
        return new Response(null, {
          status: 429,
          headers: { "retry-after": "60" },
        });
      }
      assert.equal(String(url), "http://127.0.0.1:8492/v1/chat/completions");
      assert.equal(new Headers(init?.headers).has("authorization"), false);
      if (payload.stream) {
        assert.ok(!payload.grammar.includes("My pick is"));
        return delta("Dosa for ₹120. Spice level: 1/5.");
      }
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                name: "search_restaurants",
                arguments: { query: "dosa" },
              }),
            },
          },
        ],
      });
    };
    let text = "";
    await narrate(dish, usage, signal, (t) => {
      text += t;
    });
    assert.equal(text, "My pick is Dosa for ₹120. Spice level: 1/5.");
    assert.equal(usage.provider, "smol");
    for (let i = 0; i < 2; i++) {
      assert.deepEqual(await plan("dosa", usage, signal), { query: "dosa" });
      assert.equal(usage.provider, "smol");
    }
    assert.equal(attempts, 2);
    globalThis.fetch = async () =>
      Response.json({
        choices: [
          { message: { content: '{"name":"place_order","arguments":{}}' } },
        ],
      });
    assert.equal(await plan("dosa", usage, signal), undefined);
    assert.equal(usage.provider, "unavailable");
  } finally {
    process.env = env;
    globalThis.fetch = original;
  }
});

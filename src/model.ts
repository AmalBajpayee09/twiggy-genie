import { setTimeout as wait } from "node:timers/promises";
import { z } from "zod";
import type { Dish } from "./contracts.ts";
export type Usage = {
  tokens: number;
  provider: "local" | "groq" | "rules" | "unavailable";
  streamed: boolean;
};
const selection = z.strictObject({ query: z.string().max(80) });
async function request(body: object, signal: AbortSignal) {
  const hosted = process.env.GENIE_MODEL === "groq";
  if (hosted && !process.env.GROQ_API_KEY) throw Error("MODEL_UNAVAILABLE");
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
  const send = () =>
    fetch(
      hosted
        ? "https://api.groq.com/openai/v1/chat/completions"
        : "http://127.0.0.1:8491/v1/chat/completions",
      {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          ...(hosted
            ? { Authorization: "Bearer " + process.env.GROQ_API_KEY }
            : {}),
        },
        body: JSON.stringify({
          model: hosted ? "openai/gpt-oss-20b" : "qwen3",
          temperature: 0,
          ...(hosted
            ? {
                max_completion_tokens: 512,
                reasoning_effort: "low",
                include_reasoning: false,
              }
            : { max_tokens: 96 }),
          ...body,
        }),
        signal: deadline,
      },
    );
  let response = await send();
  // Retry only an explicit rejection, never a partial stream or a commerce action.
  if (hosted && response.status === 429) {
    const retry = response.headers.get("retry-after");
    const delay = retry === null ? 2000 : Number(retry) * 1000;
    if (Number.isFinite(delay) && delay >= 0 && delay <= 9000) {
      await response.body?.cancel();
      await wait(delay + 250, undefined, { signal: deadline });
      response = await send();
    }
  }
  if (!response.ok || !response.body) {
    if (hosted) {
      const code = (await response.json().catch(() => null))?.error?.code;
      const known = [
        "invalid_api_key",
        "model_not_found",
        "rate_limit_exceeded",
        "model_decommissioned",
        "tool_use_failed",
        "model_permission_blocked_org",
        "invalid_request_error",
        "model_permission_blocked_project",
      ];
      console.warn(
        "Groq HTTP",
        response.status,
        known.includes(code) ? code : "request rejected",
      );
    }
    throw Error("MODEL_UNAVAILABLE");
  }
  return response;
}
export async function plan(text: string, usage: Usage, signal: AbortSignal) {
  if (process.env.GENIE_MODEL === "off") return;
  try {
    const res = await request(
      {
        messages: [
          {
            role: "system",
            content:
              "Call search_restaurants with requested food query or empty string for general searches. No commentary.",
          },
          { role: "user", content: text },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "search_restaurants",
              parameters: {
                type: "object",
                properties: { query: { type: "string" } },
                required: ["query"],
                additionalProperties: false,
              },
            },
          },
        ],
        ...(process.env.GENIE_MODEL === "groq"
          ? {}
          : { parallel_tool_calls: false }),
        tool_choice: "required",
      },
      signal,
    );
    const result = await res.json();
    usage.tokens += result.usage?.total_tokens ?? 0;
    const actions = result.choices[0].message.tool_calls;
    if (actions?.length !== 1) throw Error();
    const tool = actions[0].function;
    if (tool.name !== "search_restaurants") throw Error();
    const args = selection.parse(JSON.parse(tool.arguments));
    usage.provider = process.env.GENIE_MODEL === "groq" ? "groq" : "local";
    return args;
  } catch {
    if (process.env.GENIE_MODEL === "groq")
      console.warn("Groq search planning unavailable");
    usage.provider = "unavailable";
    return;
  }
}

// Constrain streamed text to verified menu facts. Neither dish text nor model output is executed.
export async function narrate(
  d: Dish,
  usage: Usage,
  signal: AbortSignal,
  write: (text: string) => void,
) {
  const hosted = usage.provider === "groq";
  if (!hosted && usage.provider !== "local") return;
  const name = d.name.replace(/[^a-zA-Z0-9 ()-]/g, "").trim();
  const choices = [
    ["My pick is ", "I’d try ", "Take a look at "],
    [name],
    [` for ₹${d.price}`, ` at ₹${d.price}`],
    [
      ` with an estimated ${d.eta_minutes}-minute delivery.`,
      `. Delivery estimate: ${d.eta_minutes} minutes.`,
      `. Spice level: ${d.spice_level}/5.`,
    ],
  ];
  const grammar =
    "root ::= " +
    choices
      .map((a) => "(" + a.map((x) => JSON.stringify(x)).join(" | ") + ")")
      .join(" ");
  const allowed = choices.reduce(
    (prefixes, a) => prefixes.flatMap((prefix) => a.map((x) => prefix + x)),
    [""],
  );
  let out = "";
  try {
    const res = await request(
      {
        messages: [
          {
            role: "system",
            content: hosted
              ? "Pick one supplied sentence. Output it verbatim, with no quotes or commentary."
              : "Introduce the suggested dish using only the supplied fields. Give price and estimated delivery or spice level.",
          },
          {
            role: "user",
            content: JSON.stringify(
              hosted
                ? allowed.slice(0, 3)
                : {
                    name,
                    price: d.price,
                    eta: d.eta_minutes,
                    spice: d.spice_level,
                  },
            ),
          },
        ],
        stream: true,
        ...(hosted ? {} : { grammar, stream_options: { include_usage: true } }),
      },
      signal,
    );
    const stream = res.body;
    if (!stream) throw Error();
    let pending = "";
    const decoder = new TextDecoder();
    for await (const chunk of stream) {
      pending += decoder.decode(chunk, { stream: true });
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data:") || line.includes("[DONE]")) continue;
        const event = JSON.parse(line.slice(5));
        usage.tokens +=
          event.usage?.total_tokens ?? event.x_groq?.usage?.total_tokens ?? 0;
        const token = event.choices?.[0]?.delta?.content;
        if (!token) continue;
        if (!allowed.some((x) => x.startsWith(out + token))) throw Error();
        out += token;
        usage.streamed = true;
        write(token);
      }
    }
    if (!allowed.includes(out)) throw Error();
  } catch {
    if (hosted) console.warn("Groq narration incomplete");
    usage.provider = "unavailable";
    if (out)
      write((allowed.find((x) => x.startsWith(out)) ?? out).slice(out.length));
  }
}

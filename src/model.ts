import { inferenceQueue } from "./inference.ts";
import { setTimeout as wait } from "node:timers/promises";
import { foodWords, normalize } from "./intent.ts";
import { z } from "zod";
import type { Dish } from "./contracts.ts";
export type Usage = {
  tokens: number;
  hostedAttempt?: boolean;
  hostedInput?: number;
  hostedOutput?: number;
  provider: "local" | "smol" | "groq" | "rules" | "unavailable";
  streamed: boolean;
};
const selection = z.strictObject({
  query: z.string().max(80),
  sort: z.enum(["balanced", "price", "speed", "rating"]).optional(),
});
export function directCPU(words: string[]) {
  return (
    process.env.GENIE_MODEL !== "off" &&
    primary() === "smol" &&
    words.length <= 1
  );
}
function hostedTokens(
  usage: Usage,
  counts?: { prompt_tokens?: number; completion_tokens?: number },
) {
  if (
    counts?.prompt_tokens !== undefined &&
    counts.completion_tokens !== undefined
  ) {
    usage.hostedInput = (usage.hostedInput ?? 0) + counts.prompt_tokens;
    usage.hostedOutput = (usage.hostedOutput ?? 0) + counts.completion_tokens;
  }
}
type Engine = "local" | "groq" | "smol";
let cooldown = 0;
const acquire = inferenceQueue(8);
const deadlines = new WeakMap<Usage, AbortSignal>();
function turnSignal(usage: Usage, signal: AbortSignal) {
  let deadline = deadlines.get(usage);
  if (!deadline) {
    deadline = AbortSignal.timeout(52000);
    deadlines.set(usage, deadline);
  }
  return AbortSignal.any([signal, deadline]);
}
const hasBackup = () => process.env.SMOL_ENABLED === "1";
function primary(): Engine {
  if (process.env.GENIE_MODEL === "smol") return "smol";
  if (process.env.GENIE_MODEL !== "groq") return "local";
  return hasBackup() && (!process.env.GROQ_API_KEY || Date.now() < cooldown)
    ? "smol"
    : "groq";
}
async function request(body: object, signal: AbortSignal, engine: Engine) {
  const hosted = engine === "groq";
  if (hosted && !process.env.GROQ_API_KEY) throw Error("MODEL_UNAVAILABLE");
  const deadline = AbortSignal.any([
    signal,
    AbortSignal.timeout(hasBackup() ? (hosted ? 5000 : 18000) : 15000),
  ]);
  const send = () =>
    fetch(
      hosted
        ? "https://api.groq.com/openai/v1/chat/completions"
        : engine === "smol"
          ? "http://127.0.0.1:8492/v1/chat/completions"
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
          model: hosted
            ? "openai/gpt-oss-20b"
            : engine === "smol"
              ? "smol"
              : "qwen3",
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
    if (hasBackup()) {
      cooldown =
        Date.now() +
        Math.min(3600000, Math.max(60000, Number.isFinite(delay) ? delay : 0));
    } else if (Number.isFinite(delay) && delay >= 0 && delay <= 9000) {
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
function engines(first: Engine): Engine[] {
  return first === "groq" && hasBackup() ? ["groq", "smol"] : [first];
}
function literals(options: string[]) {
  return "root ::= " + options.map((s) => JSON.stringify(s)).join(" | ");
}
export async function plan(text: string, usage: Usage, signal: AbortSignal) {
  if (process.env.GENIE_MODEL === "off" || signal.aborted) return;
  signal = turnSignal(usage, signal);
  const first = primary();
  for (const engine of engines(first)) {
    let release: (() => void) | undefined;
    try {
      if (engine === "smol") {
        release = await acquire(signal);
        const terms = foodWords(normalize(text)).slice(0, 12);
        // Only a literal menu term from the request or a broad search is permitted.
        const plans = [...terms, ""].map((query) => JSON.stringify(query));
        const res = await request(
          {
            messages: [
              {
                role: "system",
                content: "Choose one food search term as a JSON string.",
              },
              { role: "user", content: text.slice(0, 128) },
            ],
            grammar: literals(plans),
            max_tokens: 16,
          },
          signal,
          engine,
        );
        const data = await res.json();
        usage.tokens += data.usage?.total_tokens ?? 0;
        const raw = data.choices[0].message.content;
        if (!plans.includes(raw)) throw Error();
        const args = selection.parse({ query: JSON.parse(raw) });
        usage.provider = engine;
        return args;
      }
      if (engine === "groq") usage.hostedAttempt = true;
      const res = await request(
        {
          messages: [
            {
              role: "system",
              content:
                "Call search_restaurants with requested food query or empty string for general searches. Choose sort for ranking only, balanced by default. No commentary.",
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
                  properties: {
                    query: { type: "string" },
                    sort: {
                      type: "string",
                      enum: ["balanced", "price", "speed", "rating"],
                    },
                  },
                  required: ["query"],
                  additionalProperties: false,
                },
              },
            },
          ],
          ...(engine === "groq" ? {} : { parallel_tool_calls: false }),
          tool_choice: "required",
        },
        signal,
        engine,
      );
      const result = await res.json();
      if (engine === "groq") hostedTokens(usage, result.usage);
      usage.tokens += result.usage?.total_tokens ?? 0;
      const actions = result.choices[0].message.tool_calls;
      if (actions?.length !== 1) throw Error();
      const tool = actions[0].function;
      if (tool.name !== "search_restaurants") throw Error();
      const args = selection.parse(JSON.parse(tool.arguments));
      usage.provider = engine;
      return args;
    } catch {
      if (signal.aborted) break;
      console.warn(engine, "search planning unavailable");
    } finally {
      release?.();
    }
  }
  usage.provider = "unavailable";
}

// Constrain streamed text to verified menu facts. Neither dish text nor model output is executed.
export async function narrate(
  d: Dish,
  usage: Usage,
  signal: AbortSignal,
  write: (text: string) => void,
) {
  if (
    usage.provider === "rules" ||
    usage.provider === "unavailable" ||
    signal.aborted
  )
    return;
  const name = d.name.replace(/[^a-zA-Z0-9 ()-]/g, "").trim();
  const choices = [
    ["My pick is ", "I’d try ", "Take a look at "],
    [name],
    [` for ₹${d.price}`, ` at ₹${d.price}`],
    usage.provider === "smol"
      ? ["."]
      : [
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
  signal = turnSignal(usage, signal);
  let out = "";
  for (const engine of engines(usage.provider)) {
    const hosted = engine === "groq";
    let release: (() => void) | undefined;
    try {
      if (engine === "smol") release = await acquire(signal);
      if (engine === "groq") usage.hostedAttempt = true;
      const res = await request(
        {
          messages: [
            {
              role: "system",
              content: hosted
                ? "Pick one supplied sentence. Output it verbatim, with no quotes or commentary."
                : usage.provider === "smol"
                  ? "Name and price."
                  : "Introduce the suggested dish using only the supplied fields. Give price and estimated delivery or spice level.",
            },
            {
              role: "user",
              content: JSON.stringify(
                hosted
                  ? allowed.slice(0, 3)
                  : usage.provider === "smol"
                    ? [name, d.price]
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
          ...(hosted
            ? {}
            : {
                grammar: out
                  ? literals(
                      allowed
                        .filter((line) => line.startsWith(out))
                        .map((line) => line.slice(out.length)),
                    )
                  : grammar,
                stream_options: { include_usage: true },
              }),
        },
        signal,
        engine,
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
          if (hosted) hostedTokens(usage, event.x_groq?.usage ?? event.usage);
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
      usage.provider = engine;
      return;
    } catch {
      if (signal.aborted) break;
      if (allowed.includes(out)) {
        usage.provider = engine;
        return;
      }
      console.warn(engine, "narration incomplete");
    } finally {
      release?.();
    }
  }
  usage.provider = "unavailable";
  usage.streamed = false;
  if (out) {
    write((allowed.find((x) => x.startsWith(out)) ?? out).slice(out.length));
    usage.streamed = true;
  }
}

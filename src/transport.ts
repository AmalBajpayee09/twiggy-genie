import { appOrigin } from "./runtime.ts";
import type { Express, Request } from "express";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  McpError,
  ErrorCode,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { Database } from "./db.ts";
import { commerce } from "./commerce.ts";
import {
  inputs,
  outputs,
  descriptions,
  Rejected,
  type Tool,
} from "./contracts.ts";

const known = (name: string): name is Tool => Object.hasOwn(inputs, name);
const tools = (Object.keys(inputs) as Tool[]).map((name) => ({
  name,
  description: descriptions[name],
  inputSchema: z.toJSONSchema(inputs[name], { io: "input", target: "draft-7" }),
  outputSchema: {
    type: "object" as const,
    anyOf: [
      z.toJSONSchema(outputs[name], { target: "draft-7" }),
      z.toJSONSchema(
        z.strictObject({
          error: z.string(),
          challenge: z.string().optional(),
          message: z.string().optional(),
        }),
        { target: "draft-7" },
      ),
    ],
  },
}));
function problem(error: Rejected) {
  return {
    error: error.message,
    ...(error.challenge
      ? {
          challenge: error.challenge,
          message:
            "Ask again for explicit consent before sending high_value_ack.",
        }
      : {}),
  };
}
function mcp(db: Database, owner: string, step: number) {
  const server = new Server(
    { name: "twiggy-genie", version: "0.2.0" },
    { capabilities: { tools: {} } },
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const name = request.params.name;
    if (!known(name))
      throw new McpError(ErrorCode.InvalidParams, "Unknown tool");
    try {
      const result = await commerce(
        db,
        owner,
        name,
        request.params.arguments ?? {},
        step,
      );
      return {
        structuredContent: result,
        content: [{ type: "text" as const, text: JSON.stringify(result) }],
      };
    } catch (e) {
      const error =
        e instanceof Rejected ? problem(e) : { error: "INTERNAL_ERROR" };
      return {
        isError: true,
        structuredContent: error,
        content: [{ type: "text" as const, text: JSON.stringify(error) }],
      };
    }
  });
  return server;
}
export function mount(
  app: Express,
  db: Database,
  authenticate: (req: Request) => Promise<string>,
) {
  const step = z.coerce
    .number()
    .int()
    .min(100)
    .max(86400000)
    .parse(process.env.ORDER_STEP_MS ?? 30000);
  app.post("/api/commerce/:tool", async (req, res) => {
    const owner = await authenticate(req);
    const name = req.params.tool;
    if (!known(name)) {
      res.status(404).json({ error: "UNKNOWN_TOOL" });
      return;
    }
    try {
      res.json(await commerce(db, owner, name, req.body ?? {}, step));
    } catch (e) {
      if (!(e instanceof Rejected)) throw e;
      res
        .status(
          e.message === "FORBIDDEN"
            ? 403
            : e.message === "INVALID_INPUT"
              ? 400
              : 409,
        )
        .json(problem(e));
    }
  });
  app.all("/mcp", async (req, res) => {
    const origin = req.get("Origin");
    if (origin && origin !== appOrigin()) {
      res.status(403).json({ error: "FORBIDDEN" });
      return;
    }
    const owner = await authenticate(req);
    if (req.method !== "POST") {
      res.set("Allow", "POST").sendStatus(405);
      return;
    }
    const server = mcp(db, owner, step);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.once("close", () => {
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });
}

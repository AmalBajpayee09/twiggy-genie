import { inferenceQueue } from "./inference.ts";
import { warmWeather } from "./context.ts";
import { proxyHops } from "./runtime.ts";
import { groups } from "./groups.ts";
import { chat } from "./chat.ts";
import { mount } from "./transport.ts";
import { allergen } from "./allergens.ts";
import {
  randomUUID,
  randomBytes,
  createHash,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import express, { type ErrorRequestHandler, type Request } from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { Database, Query } from "./db.ts";
import { cities, diets } from "./data.ts";

import { centres } from "./cities.ts";
const text = z.string().trim().min(1).max(120);
const base = z.strictObject({
  city: z.enum(cities),
  diet: diets,
  allergens: z
    .array(allergen)
    .max(32)
    .transform((a) => Array.from(new Set(a))),
  budget: z.int().positive().max(1000000),
});
const profile = base.extend({
  name: text,
  address: z.string().trim().min(1).max(300),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  cuisine: text.optional(),
  spice: z.int().min(0).max(5).optional(),
});
const credentials = z.strictObject({
  email: z.email().max(254).toLowerCase(),
  password: z.string().min(12).max(128),
});
const signup = credentials.extend({ profile });
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
function key(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 ** 2 },
      (err, b) => (err ? reject(err) : resolve(b)),
    ),
  );
}
function bearer(req: Request) {
  const m = /^Bearer ([\w-]{43})$/i.exec(req.get("Authorization") ?? "");
  if (!m) throw new Failure(401, "UNAUTHORIZED");
  return digest(m[1]);
}
class Failure extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
async function issue(q: Query, id: string, minutes: number) {
  const token = randomBytes(32).toString("base64url");
  await q(
    "insert into sessions values($1,$2,now()+$3::int*interval '1 minute')",
    [digest(token), id, minutes],
  );
  return { token };
}
export async function principal(q: Query, req: Request) {
  const [user] = await q(
    "select id,email,profile,version from active_profiles where digest=$1",
    [bearer(req)],
  );
  if (!user) throw new Failure(401, "UNAUTHORIZED");
  return user;
}
export function createApp(db: Database) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", proxyHops());
  app.use(helmet(), (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  // The static frontend uses explicit bearer tokens. MCP remains same-origin.
  app.use(["/health", "/api"], (req, res, next) => {
    const origin = "https://twiggy-genie-amal09.onrender.com";
    res.vary("Origin");
    if (req.get("Origin") === origin) {
      res.set({
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE",
        "Access-Control-Max-Age": "600",
      });
      if (req.method === "OPTIONS") {
        res.sendStatus(204);
        return;
      }
    }
    next();
  });
  const limit = (n: number) =>
    rateLimit({
      windowMs: 60000,
      limit: n,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: "RATE_LIMITED" },
    });
  // Each Genie turn uses its own SDK request sequence. Keep the two IP quotas independent.
  const mcpQuota = limit(600),
    webQuota = limit(600);
  app.use(
    (req, res, next) =>
      (/^\/mcp\/?$/i.test(req.path) ? mcpQuota : webQuota)(req, res, next),
    express.json({ limit: "12kb" }),
  );
  app.get("/health", async (_req, res) => {
    const [state] = await db.query(
      "select exists(select 1 from restaurants) and exists(select 1 from dishes) as ready",
    );
    if (!state.ready) {
      res.status(503).json({ ok: false });
      return;
    }
    res.json({ ok: true });
  });
  async function register(
    data: object,
    email: string | null = null,
    hash: string | null = null,
  ) {
    const id = randomUUID();
    let result: { token: string } | undefined;
    await db.transaction(async (q) => {
      await q(
        "insert into accounts(id,email,password_hash,profile) values($1,$2,$3,$4)",
        [id, email, hash, JSON.stringify(data)],
      );
      result = await issue(q, id, email ? 1440 : 120);
    });
    return result;
  }
  app.post("/api/eval/token", limit(180), async (req, res) => {
    const data = base.parse(req.body);
    const [lat, lng] = centres[data.city];
    if (process.env.RENDER === "true") warmWeather(data.city);
    res.json(
      await register({
        ...data,
        name: "Evaluator",
        address: data.city,
        lat,
        lng,
        estimated: true,
      }),
    );
  });
  // Keep peak scrypt memory bounded, including during concurrent judge sessions.
  const reserveHash = inferenceQueue(4);
  app.use("/api/auth", limit(20));
  app.post(["/api/auth/signup", "/api/auth/login"], async (req, res) => {
    const disconnect = new AbortController();
    res.once("close", () => disconnect.abort());
    const release = await reserveHash(
      AbortSignal.any([disconnect.signal, AbortSignal.timeout(15000)]),
    ).catch(() => {
      throw new Failure(503, "TRY_AGAIN");
    });
    try {
      if (req.path.endsWith("signup")) {
        const { email, password, profile: p } = signup.parse(req.body);
        const salt = randomBytes(16).toString("hex");
        const hash = `${salt}.${(await key(password, salt)).toString("hex")}`;
        res.status(201).json(
          await register(
            {
              ...p,
              estimated:
                p.lat === centres[p.city][0] && p.lng === centres[p.city][1],
            },
            email,
            hash,
          ),
        );
      } else {
        const { email, password } = credentials.parse(req.body);
        const [user] = await db.query(
          "select id,password_hash from accounts where email=$1",
          [email],
        );
        const [salt, hash] = (
          user?.password_hash ?? `dummy.${"0".repeat(128)}`
        ).split(".");
        if (
          !timingSafeEqual(
            await key(password, salt),
            Buffer.from(hash, "hex"),
          ) ||
          !user
        )
          throw new Failure(401, "INVALID_LOGIN");
        res.json(await issue(db.query, user.id, 1440));
      }
    } finally {
      release();
    }
  });
  app.post("/api/auth/logout", async (req, res) => {
    await db.query("delete from sessions where digest=$1", [bearer(req)]);
    res.sendStatus(204);
  });
  app.get("/api/profile", async (req, res) => {
    res.json(await principal(db.query, req));
  });
  app.put("/api/profile", async (req, res) => {
    const token = bearer(req);
    const data = profile.parse(req.body);
    const [row] = await db.query(
      "update accounts set profile=$1,version=version+1 where id=(select id from active_profiles where digest=$2) returning id,email,profile,version",
      [
        JSON.stringify({
          ...data,
          estimated:
            data.lat === centres[data.city][0] &&
            data.lng === centres[data.city][1],
        }),
        token,
      ],
    );
    if (!row) throw new Failure(401, "UNAUTHORIZED");
    res.json(row);
  });
  groups(app, db, async (req) => (await principal(db.query, req)).id);
  chat(app, db, async (req) => {
    const { id, profile, version } = await principal(db.query, req);
    return { id, profile, version };
  });
  app.use(express.static("public"));
  app.use(
    express.static("dist/web", {
      setHeaders(res, path) {
        if (/-[A-Z0-9]{8}\.(js|woff2)$/.test(path))
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      },
    }),
  );
  mount(app, db, async (req) => (await principal(db.query, req)).id);
  const handler: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof Failure)
      res.status(err.status).json({ error: err.message });
    else if (err instanceof z.ZodError || err.status === 400)
      res.status(400).json({ error: "INVALID_INPUT" });
    else if (err.code === "23505")
      res.status(409).json({ error: "ACCOUNT_EXISTS" });
    else if (err.status === 413 || err.status === 415)
      res.status(err.status).json({ error: "INVALID_BODY" });
    else res.status(500).json({ error: "INTERNAL_ERROR" });
  };
  app.use(handler);
  return app;
}

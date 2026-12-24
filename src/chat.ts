import type { Express, Request, Response } from "express";
import { z } from "zod";
import type { Database } from "./db.ts";
import { history, preferences } from "./feed.ts";
import { requestSchema, runGenie, type State } from "./genie.ts";
import type { Profile } from "./catalogue.ts";
type Account = { id: string; profile: Profile; version: number };
function events(res: Response) {
  res.set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store, no-transform",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  return (event: string, data: unknown) => {
    if (!res.destroyed && !res.writableEnded)
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
}
export function chat(
  app: Express,
  db: Database,
  auth: (req: Request) => Promise<Account>,
) {
  const active = new Set<string>();
  app.get("/api/genie", async (req, res) => {
    const u = await auth(req);
    const [row] = await db.query(
      "select turns from conversations where owner=$1",
      [u.id],
    );
    res.json({
      hosted: process.env.GENIE_MODEL === "groq",
      turns: row?.turns ?? [],
      memory: await preferences(db, u.id),
      orders: await history(db, u.id),
    });
  });
  app.put("/api/memory", async (req, res) => {
    const { id } = await auth(req);
    const input = z
      .strictObject({ enabled: z.boolean(), reset: z.boolean().optional() })
      .parse(req.body);
    await db.query(
      `insert into conversations(owner,remember,learn_after) values($1,$2,case when $3 then clock_timestamp() else '-infinity'::timestamptz end)
 on conflict(owner) do update set remember=$2,learn_after=case when $3 or conversations.remember<>$2 then clock_timestamp() else conversations.learn_after end`,
      [id, input.enabled, !!input.reset],
    );
    res.json(await preferences(db, id));
  });
  app.delete("/api/genie", async (req, res) => {
    const { id } = await auth(req);
    if (active.has(id)) {
      res.sendStatus(409);
      return;
    }
    await db.query(
      "update conversations set turns='[]',state='{}' where owner=$1",
      [id],
    );
    res.sendStatus(204);
  });
  app.post("/api/genie", async (req, res) => {
    const u = await auth(req);
    const body = requestSchema.parse(req.body);
    if (active.has(u.id)) {
      res.status(409).json({ error: "BUSY" });
      return;
    }
    active.add(u.id);
    const controller = new AbortController();
    res.once("close", () => controller.abort());
    const send = events(res);
    try {
      const [record] = await db.query(
        "select turns,state from conversations where owner=$1",
        [u.id],
      );
      const state: State =
        record?.state?.profileVersion === u.version
          ? record.state
          : { profileVersion: u.version };
      const result = await runGenie(
        db,
        u.id,
        u.profile,
        req.socket.localPort ?? 0,
        req.get("authorization") ?? "",
        body,
        state,
        send,
        controller.signal,
      );
      const turns = [
        ...(record?.turns ?? []),
        { question: body.text, answer: result.text },
      ].slice(-30);
      await db.query(
        "insert into conversations(owner,turns,state) values($1,$2,$3) on conflict(owner) do update set turns=$2,state=$3",
        [u.id, JSON.stringify(turns), JSON.stringify(result.state)],
      );
      send("done", result.metrics);
    } catch {
      send("failure", "Could not save this turn. Check your cart.");
    } finally {
      active.delete(u.id);
      res.end();
    }
  });
  app.get("/api/live", async (req, res) => {
    const { id } = await auth(req);
    const send = events(res);
    let previous = "",
      tick = 0;
    let timer: NodeJS.Timeout | undefined;
    const refresh = async () => {
      if (res.destroyed) return;
      try {
        await auth(req);
        const orders = await history(db, id);
        const signature = orders.map((o) => o.order_id + o.status).join();
        if (tick === 0 || signature !== previous) {
          send("orders", orders);
          previous = signature;
        } else if (tick % 15 === 0) res.write(": heartbeat\n\n");
        tick++;
        if (!res.destroyed) timer = setTimeout(refresh, 1000);
      } catch {
        res.end();
      }
    };
    res.once("close", () => clearTimeout(timer));
    await refresh();
  });
}

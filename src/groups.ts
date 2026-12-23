import { randomUUID, randomBytes, createHash } from "node:crypto";
import type { Express, Request } from "express";
import { z } from "zod";
import type { Database } from "./db.ts";
import { inputs, Rejected } from "./contracts.ts";
import { discover, tighten } from "./catalogue.ts";
import { receipt, type Cart } from "./cart.ts";
import { preview, place, type User } from "./orders.ts";
const name = z.string().trim().min(1).max(32);
const id = z.uuid();
const actions = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("create"),
    name,
    budget: z.int().positive().max(1000000),
  }),
  z.strictObject({
    action: z.literal("join"),
    name,
    invite: z.string().regex(/^[\w-]{43}$/),
  }),
  z.strictObject({
    action: z.literal("view"),
    id,
    version: z.int().optional(),
  }),
  z.strictObject({
    action: z.literal("edit"),
    id,
    version: z.int(),
    dish: z.string().regex(/^D\d{4}$/),
    quantity: z.int().min(0).max(20),
  }),
  z.strictObject({ action: z.literal("review"), id, version: z.int() }),
  z.strictObject({
    action: z.literal("confirm"),
    id,
    proof: inputs.place_order,
  }),
]);
type Member = { name: string; items: Record<string, number> };
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export function groups(
  app: Express,
  db: Database,
  authenticate: (req: Request) => Promise<string>,
) {
  app.post("/api/group", async (req, res) => {
    const actor = await authenticate(req);
    const a = actions.parse(req.body);
    let result: unknown;
    try {
      await db.transaction(async (q) => {
        if (a.action === "create") {
          const invite = randomBytes(32).toString("base64url");
          const key = randomUUID();
          const [host] = await q("SELECT profile FROM accounts WHERE id=$1", [
            actor,
          ]);
          if (a.budget > host.profile.budget)
            throw new Rejected("BUDGET_EXCEEDED");
          await q(
            "INSERT INTO parties(id,host,invitation,expires,budget,members) VALUES($1,$2,$3,clock_timestamp()+interval '30 minutes',$4,$5)",
            [
              key,
              actor,
              hash(invite),
              a.budget,
              JSON.stringify({ [actor]: { name: a.name, items: {} } }),
            ],
          );
          result = { id: key, invite };
          return;
        }
        const [g] =
          a.action === "join"
            ? await q(
                "SELECT * FROM parties WHERE invitation=$1 AND expires>clock_timestamp() FOR UPDATE",
                [hash(a.invite)],
              )
            : await q("SELECT * FROM parties WHERE id=$1 FOR UPDATE", [a.id]);
        if (!g) throw new Rejected("INVITE_OR_GROUP_INVALID");
        const members = g.members as Record<string, Member>;
        const host = actor === g.host;
        const joining = a.action === "join" && !members[actor];
        if (a.action === "join" && joining) {
          if (g.placed || Object.keys(members).length >= 12)
            throw new Rejected("GROUP_CLOSED");
          if (
            Object.values(members).some(
              (m) => m.name.toLowerCase() === a.name.toLowerCase(),
            )
          )
            throw new Rejected("NAME_TAKEN");
          members[actor] = { name: a.name, items: {} };
        }
        if (
          !members[actor] ||
          (!host && (a.action === "confirm" || a.action === "review"))
        )
          throw new Rejected("FORBIDDEN");
        if (g.placed) {
          if (a.action !== "view") throw new Rejected("GROUP_CLOSED");
          result = { placed: true };
          return;
        }
        if ("version" in a && a.version === g.version && a.action === "view") {
          result = { unchanged: true };
          return;
        }
        if (
          (a.action === "edit" || a.action === "review") &&
          a.version !== g.version
        )
          throw new Rejected("CART_CHANGED");
        if (a.action === "edit") {
          if (a.quantity) members[actor].items[a.dish] = a.quantity;
          else delete members[actor].items[a.dish];
        }
        if (a.action === "edit" || joining) {
          g.version++;
          await q("UPDATE parties SET version=$2,members=$3 WHERE id=$1", [
            g.id,
            g.version,
            JSON.stringify(members),
          ]);
        }
        const users = (await q(
          "SELECT id,profile,version FROM accounts WHERE id=ANY($1::uuid[]) ORDER BY id FOR SHARE",
          [Object.keys(members)],
        )) as User[];
        const owner = users.find((u) => u.id === g.host);
        if (!owner || users.length !== Object.keys(members).length)
          throw new Rejected("FORBIDDEN");
        const cart: Cart = {
          version: g.version,
          quantities: {},
          restrictions: { budget: g.budget },
        };
        for (const u of users) {
          cart.restrictions = tighten(cart.restrictions, {
            diet: u.profile.diet,
            allergens: u.profile.allergens,
          });
          for (const [dish, n] of Object.entries(members[u.id].items)) {
            const count = (cart.quantities[dish] ?? 0) + n;
            if (count > 20) throw new Rejected("QUANTITY_LIMIT");
            cart.quantities[dish] = count;
          }
        }
        const r = await receipt(q, owner.profile, cart);
        const people = users.map((u) => {
          const m = members[u.id];
          const lines = r.items
            .filter((d) => m.items[d.id])
            .map((d) => ({
              dish: d.id,
              name: d.name,
              quantity: m.items[d.id],
              cost: m.items[d.id] * d.price,
            }));
          const cost = lines.reduce((t, l) => t + l.cost, 0);
          if (cost > u.profile.budget)
            throw new Rejected("MEMBER_BUDGET_EXCEEDED");
          return { name: m.name, me: actor === u.id, lines, cost };
        });
        if (a.action === "confirm") {
          const order = await place(
            q,
            owner,
            cart,
            a.proof,
            z.coerce
              .number()
              .int()
              .min(100)
              .max(86400000)
              .parse(process.env.ORDER_STEP_MS ?? 30000),
            g.id,
          );
          if (order instanceof Rejected) {
            result = { challenge: order.challenge };
            return;
          }
          await q("UPDATE parties SET placed=$2 WHERE id=$1", [
            g.id,
            order.order_id,
          ]);
          result = { placed: true };
          return;
        }
        if (a.action === "review") {
          result = await preview(q, owner, r, g.id);
          return;
        }
        const menus = await discover(q, owner.profile, cart.restrictions);
        if (!("restaurants" in menus)) throw new Rejected("INVALID_INPUT");
        result = {
          id: g.id,
          version: g.version,
          host,
          people,
          total: r.total,
          budget: r.budget,
          city: owner.profile.city,
          expires: g.expires,
          menus: menus.restaurants
            .filter((m) => !r.items.length || m.id === r.items[0].restaurant_id)
            .map((m) => ({
              name: m.name,
              dishes: m.dishes.map(({ id, name, price }) => ({
                id,
                name,
                price,
              })),
            })),
        };
      });
      res.json(result);
    } catch (err) {
      if (!(err instanceof Rejected)) throw err;
      res
        .status(err.message === "FORBIDDEN" ? 403 : 409)
        .json({ error: err.message });
    }
  });
}

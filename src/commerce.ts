import type { Database, Query } from "./db.ts";
import { discover, tighten } from "./catalogue.ts";
import { edit, save, receipt, type Cart } from "./cart.ts";
import { place, preview, track, type User } from "./orders.ts";
import {
  inputs,
  outputs,
  Rejected,
  type Call,
  type Tool,
} from "./contracts.ts";

async function execute(q: Query, user: User, call: Call, step: number) {
  const owner = user.id;
  switch (call.name) {
    case "search_restaurants":
      return discover(q, user.profile, call.args);
    case "get_menu":
      return discover(q, user.profile, call.args, call.args.restaurant_id);
    case "track_order":
    case "cancel_order":
      return track(q, owner, call.args.order_id, call.name === "cancel_order");
  }
  await q("INSERT INTO carts(owner) VALUES($1) ON CONFLICT DO NOTHING", [
    owner,
  ]);
  const [row] = await q(
    "SELECT version,quantities,restrictions FROM carts WHERE owner=$1 FOR UPDATE",
    [owner],
  );
  const cart = row as Cart;
  if (call.name === "place_order") return place(q, user, cart, call.args, step);
  if (
    call.name === "add_to_cart" ||
    call.name === "update_cart_item" ||
    call.name === "preview_order"
  )
    cart.restrictions = tighten(cart.restrictions, call.args);
  if (
    call.name !== "view_cart" &&
    (call.name !== "preview_order" || Object.keys(call.args).length)
  ) {
    edit(cart, call);
    await save(q, owner, cart);
  }
  const r = await receipt(q, user.profile, cart);
  return call.name === "preview_order" ? preview(q, user, r) : r;
}

export async function commerce(
  db: Database,
  owner: string,
  name: Tool,
  body: unknown,
  step: number,
) {
  const parsed = inputs[name].safeParse(body);
  if (!parsed.success)
    throw new Rejected(
      name === "place_order" && !Object.hasOwn(body ?? {}, "confirmation_id")
        ? "CONFIRMATION_REQUIRED"
        : "INVALID_INPUT",
    );
  const call = { name, args: parsed.data } as Call;
  let result: unknown;
  await db.transaction(async (q) => {
    // Serialize all changes for one owner, including explicit updates to profile/version.
    const [user] = await q(
      "SELECT id,profile,version FROM accounts WHERE id=$1 FOR UPDATE",
      [owner],
    );
    if (!user) throw new Rejected("FORBIDDEN");
    const value = await execute(q, user as User, call, step);
    result = value instanceof Rejected ? value : outputs[name].parse(value);
  });
  if (result instanceof Rejected) throw result;
  return result as Record<string, unknown>;
}

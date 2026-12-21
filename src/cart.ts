import {
  conflict,
  distance,
  policy,
  timed,
  type Limits,
  type Profile,
} from "./catalogue.ts";
import { Rejected, type Call, type Dish, type Receipt } from "./contracts.ts";
import type { Query } from "./db.ts";

export type Cart = {
  version: number;
  quantities: Record<string, number>;
  restrictions: Limits;
};
export async function save(q: Query, owner: string, c: Cart) {
  if (!Object.keys(c.quantities).length) c.restrictions = {};
  c.version++;
  await q(
    "UPDATE carts SET version=$2,quantities=$3,restrictions=$4 WHERE owner=$1",
    [
      owner,
      c.version,
      JSON.stringify(c.quantities),
      JSON.stringify(c.restrictions),
    ],
  );
}
export function edit(c: Cart, call: Call) {
  const lines = c.quantities;
  if (call.name === "clear_cart") c.quantities = {};
  if (call.name === "add_to_cart") {
    const { dish_id, quantity } = call.args;
    lines[dish_id] = (lines[dish_id] ?? 0) + (quantity ?? 1);
  }
  if (call.name === "update_cart_item") {
    const { dish_id, quantity, replacement_id } = call.args;
    if (!lines[dish_id]) throw new Rejected("ITEM_NOT_FOUND");
    if (replacement_id && !quantity) throw new Rejected("INVALID_INPUT");
    delete lines[dish_id];
    const target = replacement_id ?? dish_id;
    if (quantity) lines[target] = (lines[target] ?? 0) + quantity;
  }
  if (Object.values(c.quantities).some((n) => n > 20))
    throw new Rejected("QUANTITY_LIMIT");
}
export async function receipt(
  q: Query,
  profile: Profile,
  c: Cart,
): Promise<Receipt> {
  const p = policy(profile, c.restrictions);
  const ids = Object.keys(c.quantities).sort();
  const items: Receipt["items"] = [];
  let total = 0,
    eta = 0;
  if (ids.length) {
    // Lock catalogue rows through the transaction so price and availability cannot race a checkout.
    const rows = await q(
      "SELECT d.*,r.city,r.lat,r.lng,r.is_open FROM dishes d JOIN restaurants r ON d.restaurant_id=r.id WHERE d.id=ANY($1::text[]) ORDER BY d.id FOR SHARE OF d,r",
      [ids],
    );
    if (rows.length !== ids.length) throw new Rejected("DISH_NOT_FOUND");
    for (const { city, lat, lng, is_open, ...raw } of rows) {
      if (!is_open) throw new Rejected("RESTAURANT_CLOSED");
      if (city !== p.city) throw new Rejected("CITY_MISMATCH");
      const d = timed(raw as Dish, distance(p, { lat, lng }));
      const reason = conflict(d, p);
      if (reason) throw new Rejected(reason);
      if (items.length && items[0].restaurant_id !== d.restaurant_id)
        throw new Rejected("MULTIPLE_RESTAURANTS");
      const quantity = c.quantities[d.id];
      const line_total = quantity * d.price;
      total += line_total;
      if (total > p.budget) throw new Rejected("BUDGET_EXCEEDED");
      eta = Math.max(eta, d.eta_minutes);
      items.push({ ...d, quantity, line_total });
    }
  }
  return {
    items,
    version: c.version,
    total,
    fees: 0,
    budget: p.budget,
    eta_minutes: eta,
    estimated: p.estimated,
    address: p.address,
    diet: p.diet,
    allergens: p.allergens,
    validated: true,
  };
}

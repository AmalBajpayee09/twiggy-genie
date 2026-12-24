import type { Database } from "./db.ts";
import type { Receipt } from "./contracts.ts";
import { statusFor } from "./orders.ts";
export async function history(db: Database, id: string) {
  const rows = await db.query(
    `SELECT id,receipt,placed_at,cancelled,
 floor(extract(epoch from (clock_timestamp()-placed_at))*1000/step_ms) as step
 FROM orders WHERE owner=$1 ORDER BY placed_at DESC LIMIT 50`,
    [id],
  );
  return rows.map((r) => ({
    order_id: r.id as string,
    placed_at: r.placed_at.toISOString() as string,
    receipt: r.receipt as Receipt,
    status: statusFor(r.cancelled, Number(r.step)),
  }));
}
export async function preferences(db: Database, id: string) {
  const [settings] = await db.query(
    "select remember,learn_after from conversations where owner=$1",
    [id],
  );
  const enabled = settings?.remember ?? true;
  const since =
    settings?.learn_after instanceof Date
      ? settings.learn_after.getTime()
      : -Infinity;
  const orders = enabled
    ? (await history(db, id)).filter(
        (o) => o.status === "DELIVERED" && Date.parse(o.placed_at) > since,
      )
    : [];
  const counts = new Map<string, number>();
  const fav = (k: string) => counts.set(k, (counts.get(k) ?? 0) + 1);
  const list = orders.length
    ? await db.query("select id,name,cuisine from restaurants")
    : [];
  const lookup = new Map(list.map((r) => [r.id, r]));
  const items = orders.flatMap((o) => o.receipt.items);
  for (const d of items) fav(d.id);
  const usual = items.sort(
    (a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0),
  )[0];
  function mode(values: string[]) {
    const map = new Map<string, number>();
    for (const v of values) map.set(v, (map.get(v) ?? 0) + 1);
    return [...map].sort((a, b) => b[1] - a[1])[0]?.[0];
  }
  return {
    enabled,
    count: orders.length,
    usual: usual?.name,
    dish_id: usual?.id,
    restaurant: mode(items.map((d) => lookup.get(d.restaurant_id)?.name)),
    cuisine: mode(items.map((d) => lookup.get(d.restaurant_id)?.cuisine)),
    spice: mode(items.map((d) => String(d.spice_level))),
    typical: orders.length
      ? Math.round(
          orders.reduce((s, o) => s + o.receipt.total, 0) / orders.length,
        )
      : undefined,
    meal: mode(
      orders.map((o) => {
        const hour = new Date(Date.parse(o.placed_at) + 19800000).getUTCHours();
        return hour < 6
          ? "Late night"
          : hour < 11
            ? "Breakfast"
            : hour < 16
              ? "Lunch"
              : hour < 19
                ? "Snacks"
                : "Dinner";
      }),
    ),
  };
}

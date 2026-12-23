import { randomBytes, randomUUID, createHash } from "node:crypto";
import type { Query } from "./db.ts";
import { Rejected, type Args, type Receipt } from "./contracts.ts";
import { save, receipt, type Cart } from "./cart.ts";
import type { Profile } from "./catalogue.ts";

const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const secret = () => randomBytes(32).toString("base64url");
const fingerprint = (r: Receipt) => hash(JSON.stringify(r));
export type User = { id: string; profile: Profile; version: number };
export async function preview(
  q: Query,
  u: User,
  r: Receipt,
  party: string | null = null,
) {
  if (!r.items.length) throw new Rejected("EMPTY_CART");
  const confirmation_id = secret();
  const [row] = await q(
    "INSERT INTO previews(digest,owner,cart_version,profile_version,snapshot,party,expires) VALUES($1,$2,$3,$4,$5,$6,clock_timestamp()+interval '5 minutes') RETURNING expires",
    [hash(confirmation_id), u.id, r.version, u.version, fingerprint(r), party],
  );
  return {
    ...r,
    confirmation_id,
    expires_at: row.expires.toISOString(),
    high_value: r.total > 2000,
  };
}
const stages = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];
export function statusFor(cancelled: boolean, step: number) {
  return cancelled ? "CANCELLED" : stages[Math.max(0, Math.min(4, step))];
}
export async function track(
  q: Query,
  owner: string,
  id: string,
  cancel = false,
) {
  const [row] = await q(
    "SELECT * FROM orders WHERE owner=$1 AND id=$2 FOR UPDATE",
    [owner, id],
  );
  if (!row) throw new Rejected("FORBIDDEN");
  const [time] = await q(
    "SELECT floor(extract(epoch from (clock_timestamp()-placed_at))*1000/step_ms)::int AS step FROM orders WHERE owner=$1 AND id=$2",
    [owner, id],
  );
  if (cancel) {
    if (row.cancelled || time.step >= 2)
      throw new Rejected("ORDER_NOT_CANCELLABLE");
    await q("UPDATE orders SET cancelled=true WHERE owner=$1 AND id=$2", [
      owner,
      id,
    ]);
  }
  return {
    order_id: id,
    receipt: row.receipt,
    placed_at: row.placed_at.toISOString(),
    simulated: true,
    status: statusFor(cancel || row.cancelled, time.step),
  };
}
export async function place(
  q: Query,
  u: User,
  c: Cart,
  args: Args<"place_order">,
  step: number,
  party: string | null = null,
) {
  const key = hash(args.confirmation_id);
  const [token] = await q(
    "SELECT *,expires<=clock_timestamp() AS expired FROM previews WHERE digest=$1 AND owner=$2 FOR UPDATE",
    [key, u.id],
  );
  if (!token || token.party !== party || token.consumed)
    throw new Rejected("CONFIRMATION_REQUIRED");
  if (token.expired) throw new Rejected("CONFIRMATION_EXPIRED");
  if (token.cart_version !== c.version || token.profile_version !== u.version)
    throw new Rejected("CART_CHANGED");
  const r = await receipt(q, u.profile, c);
  if (!r.items.length || fingerprint(r) !== token.snapshot)
    throw new Rejected("CART_CHANGED");
  if (
    r.total > 2000 &&
    (!token.challenge ||
      !args.high_value_ack ||
      hash(args.high_value_ack) !== token.challenge)
  ) {
    const nonce = secret();
    await q("UPDATE previews SET challenge=$1 WHERE digest=$2 AND owner=$3", [
      hash(nonce),
      key,
      u.id,
    ]);
    // Return instead of throwing so the transaction commits the new challenge.
    return new Rejected("HIGH_VALUE_CONFIRMATION_REQUIRED", nonce);
  }
  const consumed = await q(
    "UPDATE previews SET consumed=true WHERE digest=$1 AND owner=$2 AND NOT consumed AND expires>clock_timestamp() RETURNING digest",
    [key, u.id],
  );
  if (!consumed.length) throw new Rejected("CONFIRMATION_EXPIRED");
  const id = randomUUID();
  await q(
    "INSERT INTO orders(id,owner,preview,receipt,step_ms) VALUES($1,$2,$3,$4,$5)",
    [id, u.id, key, JSON.stringify(r), step],
  );
  c.quantities = {};
  if (!party) await save(q, u.id, c);
  return track(q, u.id, id);
}

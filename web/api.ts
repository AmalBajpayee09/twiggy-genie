import type { z } from "zod";
import type { outputs, Tool } from "../src/contracts.ts";
import type { history, preferences } from "../src/feed.ts";
import type { ChatRequest } from "../src/genie.ts";
export type Data<T extends Tool> = z.infer<(typeof outputs)[T]>;
export type Menu = Data<"get_menu">;
export type Pick = Menu["dishes"][number] & {
  cuisine: string;
  restaurant: string;
};
export type Order = Awaited<ReturnType<typeof history>>[number];
export type Memory = Awaited<ReturnType<typeof preferences>>;
export type Profile = {
  name: string;
  address: string;
  city: string;
  diet: string;
  allergens: string[];
  budget: number;
  lat: number;
  lng: number;
  estimated?: boolean;
  cuisine?: string;
  spice?: number;
};
export type Turn = {
  id: string;
  question: string;
  answer: string;
  items?: Pick[];
  alternative?: number;
  trace?: Tool[];
  mode?: string;
};
export type Snapshot = {
  hosted: boolean;
  orders: Order[];
  memory: Memory;
  turns: Turn[];
};
export const cities: Record<string, number[]> = {
  Bengaluru: [12.9716, 77.5946],
  Mumbai: [19.076, 72.8777],
  Delhi: [28.6139, 77.209],
  Hyderabad: [17.385, 78.4867],
  Chennai: [13.0827, 80.2707],
  Pune: [18.5204, 73.8567],
};
export const cuisines = [
  "South Indian",
  "Chinese",
  "Biryani",
  "Street Food",
  "Healthy",
  "Desserts",
  "North Indian",
  "Seafood",
];
export const trace: Record<Tool, string> = {
  view_cart: "Checked cart",
  search_restaurants: "Matched menus",
  get_menu: "Checked menu",
  add_to_cart: "Adding item",
  update_cart_item: "Editing cart",
  clear_cart: "Clearing cart",
  preview_order: "Validating order",
  place_order: "Checking consent",
  track_order: "Tracking",
  cancel_order: "Cancelling",
};
export const readError = (e: unknown) =>
  e instanceof Error ? e.message : "Connection lost";
declare const TWIGGY_API: string;

// Only readiness is retried. A failed write may already have committed.
export async function waitForKitchen(signal: AbortSignal) {
  const until = AbortSignal.any([signal, AbortSignal.timeout(95000)]);
  for (let n = 0; !until.aborted; n++) {
    try {
      const r = await fetch(`${TWIGGY_API}/health`, {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.any([until, AbortSignal.timeout(15000)]),
      });
      if (r.ok && (await r.json()).ok === true) return;
    } catch {
      if (until.aborted) break;
    }
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(5000, 750 * 2 ** n)),
    );
  }
  throw Error("The kitchen is still waking up. Please retry.");
}
// The opening belongs to this tab. No account data survives a session change.
export function clearAccountSession() {
  const seen = sessionStorage.getItem("twiggy-intro") === "1";
  sessionStorage.clear();
  if (seen) sessionStorage.setItem("twiggy-intro", "1");
}

export async function api<T>(
  path: string,
  body?: object,
  method = body ? "POST" : "GET",
  signal?: AbortSignal,
): Promise<T> {
  const token = sessionStorage.getItem("token");
  const r = await fetch(`${TWIGGY_API}/api/${path}`, {
    redirect: "error",
    method,
    signal,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const code = (await r.json().catch(() => ({}))).error ?? "Request failed";
    if (
      r.status === 401 &&
      code === "UNAUTHORIZED" &&
      token &&
      sessionStorage.getItem("token") === token
    ) {
      clearAccountSession();
      location.reload();
    }
    throw Error(code.replaceAll("_", " ").toLowerCase());
  }
  return r.status === 204 ? (undefined as T) : await r.json();
}
export async function stream(
  path: "genie" | "live",
  body: ChatRequest | undefined,
  signal: AbortSignal,
  receive: (type: string, value: unknown) => void,
) {
  const r = await fetch(`${TWIGGY_API}/api/${path}`, {
    redirect: "error",
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + sessionStorage.getItem("token"),
    },
    body: JSON.stringify(body),
    signal,
  });
  if (!r.ok || !r.body)
    throw Error("Connection interrupted. Please try again.");
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    const parts = buf.split("\n\n");
    buf = parts.pop() ?? "";
    for (const p of parts) {
      if (!p.startsWith("event: ")) continue;
      const [type, data] = p.split("\n");
      receive(type.slice(7), JSON.parse(data.slice(6)));
    }
  }
}

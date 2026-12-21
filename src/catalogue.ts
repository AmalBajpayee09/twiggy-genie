import { Rejected, type Args, type Dish } from "./contracts.ts";
import type { Query } from "./db.ts";
export type Limits = Args<"preview_order">;
export type Profile = Required<
  Pick<Limits, "diet" | "budget" | "allergens">
> & {
  city: string;
  lat: number;
  lng: number;
  address: string;
  estimated: boolean;
};
const dietRank = { jain: 0, veg: 1, eggetarian: 2, nonveg: 3 };
export function tighten(a: Limits, b: Limits): Limits {
  const diet =
    a.diet && b.diet
      ? dietRank[a.diet] < dietRank[b.diet]
        ? a.diet
        : b.diet
      : (a.diet ?? b.diet);
  return {
    diet,
    allergens: [
      ...new Set([...(a.allergens ?? []), ...(b.allergens ?? [])]),
    ].sort(),
    budget:
      a.budget && b.budget
        ? Math.min(a.budget, b.budget)
        : (a.budget ?? b.budget),
    max_eta:
      a.max_eta && b.max_eta
        ? Math.min(a.max_eta, b.max_eta)
        : (a.max_eta ?? b.max_eta),
  };
}
export function policy(p: Profile, limits: Limits) {
  const merged = tighten(p, limits);
  return {
    ...p,
    diet: merged.diet ?? p.diet,
    allergens: merged.allergens ?? p.allergens,
    budget: merged.budget ?? p.budget,
    max_eta: merged.max_eta,
  };
}
export function conflict(d: Dish, p: Profile & Limits) {
  if (
    p.allergens.some(
      (a) => d.allergens.includes(a) || (a === "egg" && d.veg_type === "egg"),
    )
  )
    return "ALLERGEN_CONFLICT";
  if (
    (d.veg_type === "nonveg" && p.diet !== "nonveg") ||
    (d.veg_type === "egg" && dietRank[p.diet] < 2) ||
    (p.diet === "jain" && !d.jain_friendly)
  )
    return "DIET_CONFLICT";
  if (p.max_eta !== undefined && d.eta_minutes > p.max_eta)
    return "ETA_EXCEEDED";
  if (d.price > p.budget) return "BUDGET_EXCEEDED";
}
type Point = { lat: number; lng: number };
export function distance(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function timed(d: Omit<Dish, "eta_minutes">, km: number): Dish {
  return { ...d, eta_minutes: d.prep_minutes + Math.ceil((km * 60) / 25) };
}
export async function discover(
  q: Query,
  p: Profile,
  f: Args<"search_restaurants">,
  restaurant?: string,
) {
  if (f.city && f.city !== p.city) throw new Rejected("CITY_MISMATCH");
  const effective = policy(p, f);
  const rows = await q(
    "SELECT id,name,city,cuisine,rating,is_open,lat,lng FROM restaurants WHERE city=$1 AND ($2::text IS NULL OR id=$2) ORDER BY rating DESC,id",
    [p.city, restaurant ?? null],
  );
  if (restaurant && !rows.length) throw new Rejected("RESTAURANT_NOT_FOUND");
  if (restaurant && !rows[0].is_open) throw new Rejected("RESTAURANT_CLOSED");
  const eligible = rows.filter(
    (r) =>
      r.is_open &&
      r.rating >= (f.min_rating ?? 0) &&
      r.cuisine.toLowerCase().includes(f.cuisine?.toLowerCase() ?? ""),
  );
  const dishes = await q(
    "SELECT * FROM dishes WHERE restaurant_id=ANY($1::text[]) ORDER BY rating DESC,id",
    [eligible.map((r) => r.id)],
  );
  const query = f.query?.toLowerCase() ?? "";
  const restaurants = eligible.map((r) => {
    const km = distance(p, { lat: r.lat, lng: r.lng });
    const matches = dishes
      .filter((d) => d.restaurant_id === r.id)
      .map((d) => timed(d as Dish, km))
      .filter(
        (d) =>
          !conflict(d, effective) &&
          d.price <= (f.max_price ?? Infinity) &&
          d.rating >= (f.min_dish_rating ?? 0) &&
          d.spice_level >= (f.min_spice ?? 0) &&
          d.spice_level <= (f.max_spice ?? 5) &&
          [r.name, r.cuisine, d.name].some((name) =>
            name.toLowerCase().includes(query),
          ),
      );
    return {
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      rating: r.rating,
      is_open: true,
      distance_km: Number(km.toFixed(3)),
      estimated: p.estimated,
      dishes: matches,
    };
  });
  if (restaurant) return restaurants[0];
  return {
    restaurants: restaurants
      .filter((r) => r.dishes.length)
      .slice(0, f.limit ?? 20),
  };
}

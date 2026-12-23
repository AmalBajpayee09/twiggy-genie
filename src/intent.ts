import { translate } from "./language.ts";
import { allergen } from "./allergens.ts";
import type { Args } from "./contracts.ts";
import { tighten } from "./catalogue.ts";
export type Filters = Args<"search_restaurants">;
const foods =
  /\b(chicken|biryani|dosa|paneer|pr[ao]wn|shrimp|curry|rice|noodles|chilli|roll|idli|sambar|vada|upma|medu|lemon|masala|mysore|fish|mutton|crab|egg|fried|hakka|manchurian|schezwan|chettinad|kung|pao|pav|bhaji|pani|puri|dabeli|bhel|chaat|sprouts|tikka|salad|millet|khichdi|grilled|bowl|quinoa|rasmalai|fruit|custard|chikki|gulab|jamun|chocolate|brownie|jeera|chole|bhature|dal|makhani|aloo|paratha|rogan|josh|butter|kadai|thali|fry|pizza|sushi|burger|pasta|drink|coffee|tea|soup|samosa|naan|taco|momo|sandwich|cake|ice cream|tofu|mushroom)\b/g;
const exclusions =
  /\b(?:no|without|avoid|exclude|allergic to|allergy to|free of)\s+(peanuts?|tree[ _-]?nuts?|milk|dairy|gluten|wheat|soy|eggs?|shellfish|nuts?|lactose)\b|\b(peanuts?|tree[ _-]?nuts?|milk|dairy|gluten|wheat|soy|eggs?|shellfish|nuts?|lactose)(?:[- ]free| allergy| bilkul nahi| nahi)\b/g;
const ingredient =
  "(?:peanuts?|tree[ _-]?nuts?|milk|dairy|gluten|wheat|soy|eggs?|shellfish|nuts?|lactose)";
const list = new RegExp(
  String.raw`\b(?:no|without|avoid|exclude|allergic to|allergy to|free of)\s+${ingredient}(?:(?:,\s*(?:and |or )?|\s+(?:and|or)\s+)${ingredient})+\b`,
  "g",
);
export const normalize = (s: string) =>
  translate(s)
    .replace(list, (m) =>
      m.replace(/,\s*(?:and |or )?|\s+(?:and|or)\s+/g, " without "),
    )
    .replace(/(\d),(?=\d{3}\b)/g, "$1")
    .replace(/\bbiryanis?\b|\bbiriyani\b/g, "biryani")
    .replace(
      /\b(dosa|idli|roll|burger|pizza|salad|prawn|momo|samosa|vada)s\b/g,
      "$1",
    )
    .replace(/\bshrimp\b/g, "prawn")
    .replace(/\bchili\b/g, "chilli")
    .replace(/\bnon[- ]veg(?:etarian)?\b/g, "nonveg")
    .trim();
export const foodWords = (s: string) => [
  ...new Set(s.replace(exclusions, "").match(foods) ?? []),
];
export function quantity(s: string) {
  const words: Record<string, number> = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    do: 2,
    teen: 3,
    ek: 1,
  };
  const hit = s.match(
    /(?:^|\b(?:order|for|make it|add|get me|change it to|make that|quantity|just|want|please order|i want)\s+)(\d+|one|two|three|four|five|six|seven|eight|nine|ten|do|teen|ek)\b(?!\s*(?:min|rupee|rs|ke andar|not))/,
  )?.[1];
  return hit ? (words[hit] ?? Number(hit)) : undefined;
}
export function parse(s: string, prior: Filters = {}) {
  const allergens: string[] = [];
  for (const m of s.matchAll(exclusions)) {
    const a = m[1] ?? m[2];
    if (/^nuts?$/.test(a)) allergens.push("tree_nut", "peanut");
    else allergens.push(a.replace(/tree[ -]?nuts?/, "tree_nut"));
  }
  const minutes = s.match(/(\d+)\s*(?:min(?:ute)?s?|mins?)\b/)?.[1];
  const money = s.replace(/\d+\s*min(?:ute)?s?\b/g, "");
  const rupees =
    money.match(
      /(?:under|within|below|max(?:imum)?|less than|up to|at most|budget(?: of)?|cheaper than|no more than|₹)\s*(?:rs\.?|inr|₹)?\s*(\d+)/,
    )?.[1] ?? money.match(/(\d+)\s*(?:rupees|rs|ke andar)/)?.[1];
  const diet = /\bjain\b/.test(s)
    ? "jain"
    : /\b(veg|vegetarian|meatless)\b/.test(s)
      ? "veg"
      : /eggetarian/.test(s)
        ? "eggetarian"
        : undefined;
  const limits = tighten(prior, {
    diet,
    allergens: allergens.map((a) => allergen.parse(a)),
    budget: rupees ? Number(rupees) : undefined,
    max_eta: minutes ? Number(minutes) : undefined,
  });
  const cuisine = s
    .match(
      /\b(south indian|north indian|chinese|street food|seafood|healthy|desserts?)\b/,
    )?.[1]
    ?.replace(/^dessert$/, "desserts");
  const mild = /mild|not spicy|less spicy|light|no spice/.test(s);
  const filters: Filters = {
    ...limits,
    cuisine: cuisine ?? prior.cuisine,
    min_spice: mild
      ? undefined
      : /spicy|teekha|hot food/.test(s)
        ? 4
        : prior.min_spice,
    max_spice: mild ? 2 : prior.max_spice,
  };
  return filters;
}
export function uncertain(s: string) {
  return (
    /\b(vegan|halal|kosher|sesame|cashew|almond|diabetic|mustard|celery|oats?|honey|nut[- ]free|no onion|no garlic|sugar[- ]free|no sugar|low sodium)\b/.test(
      s,
    ) ||
    /\b(allerg\w*|without|avoid|exclude|no)\b/.test(
      s.replace(exclusions, "").replace(/no spice|no more than/g, ""),
    )
  );
}

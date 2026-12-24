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
    .replace(/^(?:actually|please|okay|ok)[, ]+/, "")
    .replace(/\b(?:aadha|adha) ghante?\b/g, "30 minutes")
    .replace(/\b(?:half[- ]an[- ]hour|half[- ]hour)\b/g, "30 minutes")
    .replace(/\b(?:cannot|can't|unable to) digest\b/g, "without")
    .replace(/\b(?:not more than|no higher than)\b/g, "at most")
    .replace(/\bnot (?:a fan of|into)\b/g, "without")
    .replace(/\b(?:lactose|dairy)[- ]intoleran(?:ce|t)\b/g, "without dairy")
    .replace(/\b(?:allergy|allergic)\s*:\s*/g, "without ")
    .replace(/\b(?:meat[- ]free|pure veg)\b/g, "vegetarian")
    .replace(/\b(?:mera|my) budget (?:hai|is)(?: of)?\b/g, "budget")
    .replace(/\b(?:a|one) hundred\b/g, "100")
    .replace(/[’]/g, "'")
    .replace(
      /\b(?:half (?:an? )?hour|aad?ha ghanta|adhe ghante|aadhe ghante)\b/g,
      "30 minutes",
    )
    .replace(/\b(?:a )?quarter (?:of )?(?:an? )?hour\b/g, "15 minutes")
    .replace(/\b(?:one|an|ek) (?:hour|ghanta|ghante)\b/g, "60 minutes")
    .replace(
      /\b(fifteen|twenty|thirty|forty five|forty-five|bees|tees) (?:minutes?|mins?)\b/g,
      (_, word: string) =>
        ({
          fifteen: 15,
          twenty: 20,
          thirty: 30,
          "forty five": 45,
          "forty-five": 45,
          bees: 20,
          tees: 30,
        })[word] + " minutes",
    )
    .replace(
      /\b(?:can't|cannot|can not|don't|do not|unable to) (?:eat|have|consume|tolerate|take)\b|\b(?:sensitive|intolerant) to\b|\ballergic (?:to|from)\b/g,
      "without",
    )
    .replace(
      /\b(lactose|dairy|milk|gluten|soy|eggs?|wheat|peanuts?) (?:intoleran(?:t|ce)|sensitivity|se dikkat|nahi chahiye)\b/g,
      "without $1",
    )
    .replace(
      /\b(?:free from|allergy (?:to|of)|strictly no|not with)\b/g,
      "without",
    )
    .replace(/\b(?:rs\.?|inr)\s*(?=\d)/g, "₹")
    .replace(/\b(?:two|three|four|five) hundred\b/g, (w) =>
      String(
        ({ two: 2, three: 3, four: 4, five: 5 }[w.split(" ")[0]] ?? 0) * 100,
      ),
    )
    .replace(/\bnot (?:too|very) spicy\b/g, "mild")
    .replace(
      /\b(?:mere paas(?= ₹?\d)|my limit is|i (?:only )?have(?= ₹?\d)|i can spend|mera budget(?: hai)?|budget (?:hai|is|of)|spend up to|budget\s*[:=])\s*/g,
      "budget ",
    )
    .replace(
      /\b(\d+) (?:bucks|rupaye|rupee|rs|ka budget|ka hi budget)\b/g,
      "$1 rupees",
    )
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
    /(?:^|\b(?:order|for|make it|add|get me|change (?:that|it) to|make that|quantity|just|want|please order|i want)\s+)(\d+|one|two|three|four|five|six|seven|eight|nine|ten|do|teen|ek)\b(?!\s*(?:min|rupee|rs|ke andar|not|se kam|tak|bucks|stars?|rated|rating))/,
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
  const smallest = (values: number[]) =>
    values.length ? Math.min(...values) : undefined;
  const minutes = smallest(
    [...s.matchAll(/(\d+)\s*min(?:ute)?s?\b/g)].map((m) => Number(m[1])),
  );
  const money = s.replace(/\d+\s*min(?:ute)?s?\b/g, "time");
  const rupees = smallest(
    [
      ...money.matchAll(
        /(?:\b(?:under|within|below|max(?:imum)?|less than|up to|at most|budget|cheaper than|no more than|limit of|upto)\s*₹?|₹)\s*(\d+)|(\d+)\s*(?:rupees|rs|ke andar)\b/g,
      ),
    ].map((m) => Number(m[1] ?? m[2])),
  );
  const rating =
    s.match(
      /\b(?:(?:restaurant|dish) )?(?:rating(?: of)?|rated|stars?)\s*(?:is )?(above|over|higher than|greater than|at least|minimum|of|>=|>)?\s*(\d+(?:\.\d+)?)/,
    ) ??
    s.match(
      /\b(above|over|at least|minimum)?\s*(\d+(?:\.\d+)?)\+?[- ](?:stars?|rated|rating)\b/,
    );
  const threshold = rating
    ? Number(rating[2]) +
      (/^(above|over|higher than|greater than|>)$/.test(rating[1]) ? 1e-9 : 0)
    : undefined;
  const restaurantRating = rating?.[0].startsWith("restaurant");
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
    budget: rupees,
    max_eta: minutes,
  });
  const cuisine = s
    .match(
      /\b(south indian|north indian|chinese|street food|seafood|healthy|desserts?)\b/,
    )?.[1]
    ?.replace(/^dessert$/, "desserts");
  const mild = /mild|not spicy|less spicy|light|no spice/.test(s);
  const filters: Filters = {
    ...limits,
    min_rating: restaurantRating ? threshold : prior.min_rating,
    min_dish_rating: restaurantRating
      ? prior.min_dish_rating
      : (threshold ?? prior.min_dish_rating),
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
    /\b(intoleran\w*|keto|paleo|sensitive|sensitivity|free from|vegan|halal|kosher|sesame|cashew|almond|diabetic|mustard|celery|oats?|honey|nut[- ]free|no onion|no garlic|sugar[- ]free|no sugar|low sodium|low carb|ginger[- ]free|pescatarian|onion[- ]free|garlic[- ]free|cilantro|coriander|soybean|mushroom[- ]free|coeliac|celiac|cross contamination|avoid traces)\b/.test(
      s,
    ) ||
    /\b[a-z]+[- ]free\b/.test(s.replace(exclusions, "")) ||
    /\b(allerg\w*|without|avoid|exclude|no)\b/.test(
      s.replace(exclusions, "").replace(/no spice|no more than/g, ""),
    )
  );
}

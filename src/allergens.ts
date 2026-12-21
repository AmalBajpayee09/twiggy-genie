import { z } from "zod";
const text = z.string().trim().min(1).max(120);
const aliases: Record<string, string> = {
  peanuts: "peanut",
  milk: "dairy",
  lactose: "dairy",
  eggs: "egg",
  tree_nuts: "tree_nut",
  soya: "soy",
  wheat: "gluten",
};
export const allergen = text
  .transform((s) => s.toLowerCase().replace(/[ -]+/g, "_"))
  .transform((s) => (Object.hasOwn(aliases, s) ? aliases[s] : s))
  .pipe(
    z.enum([
      "peanut",
      "dairy",
      "egg",
      "tree_nut",
      "soy",
      "shellfish",
      "gluten",
    ]),
  );

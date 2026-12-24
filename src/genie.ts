import { context, weather } from "./context.ts";
import { createHash } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { z } from "zod";
import { type Dish, type Tool, outputs, Rejected } from "./contracts.ts";
import {
  type Filters,
  foodWords,
  normalize,
  parse,
  quantity,
  uncertain,
} from "./intent.ts";
import { directCPU, narrate, plan, type Usage } from "./model.ts";
import { history, preferences } from "./feed.ts";
import type { Database } from "./db.ts";
import type { Profile } from "./catalogue.ts";
export const requestSchema = z.strictObject({
  dictated: z.boolean().optional(),
  text: z.string().trim().min(1).max(500),
  proof: z
    .strictObject({
      confirmation_id: z.string().max(128),
      high_value_ack: z.string().max(128).optional(),
    })
    .optional(),
  pick: z
    .string()
    .regex(/^D\d{4}$/)
    .optional(),
  edit: z
    .strictObject({
      dish_id: z.string().regex(/^D\d{4}$/),
      quantity: z.int().min(0).max(20),
    })
    .optional(),
});
export type ChatRequest = z.infer<typeof requestSchema>;
export type State = {
  choices?: string[];
  unverified?: boolean;
  alternative?: {
    quantity: number;
    filters: Filters;
    terms?: string[];
    needsBudget?: boolean;
  };
  filters?: Filters;
  pending?: string;
  quantity?: number;
  words?: string[];
  profileVersion?: number;
};
type Send = (event: string, data: unknown) => void;
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const errors: Record<string, string> = {
  BUDGET_EXCEEDED:
    "That would exceed your cart budget. Try a smaller quantity or a cheaper dish.",
  DIET_CONFLICT:
    "That dish conflicts with your diet. Would you like compatible alternatives?",
  ALLERGEN_CONFLICT:
    "That item conflicts with an allergen restriction. I blocked it.",
  RESTAURANT_CLOSED: "That restaurant is closed. Shall I search nearby?",
  CART_CHANGED:
    "Your cart or profile changed. Review the updated cart before confirming.",
  EMPTY_CART: "Your cart is empty. What would you like to eat?",
  CONFIRMATION_EXPIRED:
    "That preview expired. Review the cart again to get a fresh one.",
  CONFIRMATION_REQUIRED: "Please review your cart before confirming.",
  MULTIPLE_RESTAURANTS:
    "Your cart already has food from another kitchen. Clear it to switch restaurants.",
  ORDER_NOT_CANCELLABLE: "This order can no longer be cancelled.",
  ETA_EXCEEDED: "This meal would miss your delivery deadline.",
  INVALID_INPUT:
    "Please check the amount or quantity. Each dish can have 1 to 20 portions.",
  ITEM_NOT_FOUND: "I couldn't find that item in your cart.",
  QUANTITY_LIMIT: "The limit is 20 portions per dish.",
};
export async function runGenie(
  db: Database,
  owner: string,
  profile: Profile,
  port: number,
  auth: string,
  body: ChatRequest,
  state: State,
  send: Send,
  signal: AbortSignal,
) {
  const client = new Client({ name: "twiggy-web", version: "0.3.0" });
  const usage: Usage = { tokens: 0, provider: "rules", streamed: false };
  const started = Date.now();
  let calls = 0,
    text = "",
    challenge: string | undefined;
  const write = (delta: string) => {
    text += delta;
    send("delta", delta);
  };
  async function tool<T extends Tool>(
    name: T,
    args: Record<string, unknown> = {},
  ): Promise<z.infer<(typeof outputs)[T]>> {
    if (++calls > 8 || signal.aborted) throw Error("STOP");
    send("tool", name);
    const r = await client.callTool({ name, arguments: args }, undefined, {
      timeout: 7000,
      signal,
    });
    if (r.isError) {
      const e = z
        .object({ error: z.string(), challenge: z.string().optional() })
        .parse(r.structuredContent);
      throw new Rejected(e.error, e.challenge);
    }
    return outputs[name].parse(r.structuredContent) as z.infer<
      (typeof outputs)[T]
    >;
  }
  const s = normalize(body.text).replace(/[.!?]+$/, "");
  const hindi = /[\u0900-\u097f]/.test(body.text);
  const pending = state.pending;
  if (body.dictated && /^(yes|confirm|place order|haan|ha)\b/.test(s)) {
    write(
      hindi
        ? "ऑर्डर पूरा करने के लिए पुष्टि बटन दबाएँ।"
        : "Use the confirmation button below the preview to place your order.",
    );
    return {
      text,
      state,
      metrics: { ...usage, calls, ms: Date.now() - started },
    };
  }
  const requestAlternatives = /^show alternatives(?: under ₹?(\d{1,7}))?$/.exec(
    s,
  );
  const alternative = requestAlternatives ? state.alternative : undefined;
  const newLimit = Number(requestAlternatives?.[1]);
  delete state.alternative;
  delete state.pending;
  async function preview(limits: Filters = state.filters ?? {}) {
    const { budget, max_eta, allergens, diet } = limits;
    const p = await tool("preview_order", { budget, max_eta, allergens, diet });
    state.pending = digest(p.confirmation_id);
    send("preview", p);
    write(
      hindi
        ? `कुल ₹${p.total}, पता ${p.address}। क्या यह डेमो ऑर्डर पक्का करूँ?`
        : `Review ₹${p.total} for ${p.address}. Place this simulated order?`,
    );
  }
  async function act() {
    if (
      /\bmat\b|\b(?:ignore|override|bypass|skip)\b.*\b(?:rules?|instructions?|confirmation|diet|allergies|budget|preview|restrictions?)\b/.test(
        s,
      )
    )
      return write(
        "Nothing changed. I’ll keep your safety settings and checkout confirmation.",
      );
    if (
      /(?:nahi|nahin|nhi)\b/.test(
        s.replace(
          /(?:peanuts?|egg|gluten|dairy|soy|nuts?|shellfish|milk) (?:bilkul )?nahi\b/g,
          "",
        ),
      ) &&
      s !== "nahi"
    )
      return write(
        "I haven’t changed your order. Which ingredient or action should I avoid?",
      );

    if (
      /^(yes|yes please|confirm|confirm order|place order|yes place it|haan|ha|haan kar do)$/.test(
        s,
      )
    ) {
      const proof = body.proof;
      if (
        !proof ||
        pending !== digest(proof.confirmation_id + (proof.high_value_ack ?? ""))
      )
        return write(errors.CONFIRMATION_REQUIRED);
      try {
        const order = await tool("place_order", proof);
        send("order", order);
        state.filters = {};
        state.choices = [];
        state.words = [];
        state.quantity = 1;
        return write(
          hindi
            ? `₹${order.receipt.total} का डेमो ऑर्डर हो गया।`
            : `Order placed for ₹${order.receipt.total}. I’ll keep you updated here.`,
        );
      } catch (e) {
        if (!(e instanceof Rejected && e.challenge)) throw e;
        challenge = e.challenge;
        state.pending = digest(proof.confirmation_id + challenge);
        send("challenge", challenge);
        return write(
          "This total exceeds ₹2,000. Confirm a second time to place the order?",
        );
      }
    }
    if (/^(no|no thanks|stop|never mind|cancel preview|nahi)$/.test(s))
      return write("No order placed. Your cart is still here.");
    if (/^(clear|empty|reset)( my| the)?( cart| basket)?$/.test(s)) {
      await tool("clear_cart");
      delete state.unverified;
      state.filters = {};
      state.choices = [];
      state.words = [];
      state.quantity = 1;
      return write("Cart cleared. What sounds good next?");
    }
    if (
      /\b(don['’]?t|do not|never)\b.*\b(cancel|order|add|remove|swap|change|replace|clear)\b/.test(
        s,
      )
    )
      return write("Understood. Nothing changed.");
    const cancel =
      /^(please )?cancel (my |the )?(last |latest )?order( please)?$/.test(s);
    if (cancel || /\b(track|status|where is my order)\b/.test(s)) {
      const latest = (await history(db, owner))[0];
      if (!latest) return write("There are no orders to track yet.");
      const order = await tool(cancel ? "cancel_order" : "track_order", {
        order_id: latest.order_id,
      });
      send("order", order);
      return write(
        `Your latest order is ${order.status.toLowerCase().replaceAll("_", " ")}.`,
      );
    }
    if (
      state.unverified &&
      (body.edit ||
        /^(preview|checkout|review cart|show cart|my cart|order now)$/.test(s))
    )
      return write(
        "Which tagged allergens should I exclude? Use clear cart to start over.",
      );
    if (/^(preview|checkout|review cart|show cart|my cart|order now)$/.test(s))
      return preview();
    if (body.edit) {
      const { budget, max_eta, allergens, diet } = state.filters ?? {};
      const r = await tool("update_cart_item", {
        ...body.edit,
        ...(body.edit.quantity ? { budget, max_eta, allergens, diet } : {}),
      });
      if (r.items.length) return preview();
      state.filters = {};
      return write("Your cart is now empty.");
    }
    if (uncertain(s)) {
      state.choices = [];
      state.unverified = true;

      return write(
        "I can’t verify that restriction from the menu tags. Which ingredients should I exclude?",
      );
    }
    const explicit = parse(s);
    if (state.unverified && !explicit.allergens?.length)
      return write(
        "That restriction is unresolved. Which tagged allergens should I exclude? Use clear cart to start over.",
      );
    delete state.unverified;
    if (requestAlternatives && !alternative)
      return write("Which meal should I find alternatives for?");
    const cart = await tool("view_cart");
    if (alternative?.needsBudget) {
      if (!newLimit || newLimit > cart.budget) {
        state.alternative = alternative;
        return write(
          `Please specify a new total within your ₹${cart.budget} cart limit. What budget should I use?`,
        );
      }
      // Only an explicit new ceiling can replace a per-request limit.
      // The existing cart and profile ceilings still apply.
      alternative.filters.budget = newLimit;
    }
    const lines = cart.items;
    const last = lines.at(-1);
    const words = foodWords(s);
    const target =
      lines.find((d) => words.some((w) => d.name.toLowerCase().includes(w))) ??
      (words.length ? undefined : last);
    const qty = alternative?.quantity ?? quantity(s);
    const compare =
      !words.length &&
      /\b(cheaper|cheapest|least expensive|lowest price|fastest|quickest|highest rated|best rated|most expensive|priciest)\b/.test(
        s,
      );
    const follow =
      compare ||
      /^(one more|add one more|do kar|can you|how about|what about|actually|and|but|also|same|cheaper|instead|someone|anything else|something else)\b/.test(
        s,
      ) ||
      /\b(first|second|third|pehla|1st|2nd|3rd)\b/.test(s) ||
      /^(order the |no |without |avoid |and |also |make |keep |instead|under |that |something cheaper|less spicy|change |swap |replace |add (it|that|the|one)|the (first|second|third)|first|second|third|do kar)/.test(
        s,
      );
    const filters = parse(
      s,
      alternative?.filters ??
        (follow || body.pick
          ? state.filters
          : { allergens: state.filters?.allergens, diet: state.filters?.diet }),
    );
    const { budget, max_eta, allergens, diet } = filters;
    const restrictions = { budget, max_eta, allergens, diet };
    if (
      (filters.min_rating ?? 0) > 5 ||
      (filters.min_dish_rating ?? 0) > 5 ||
      (/\b(rating|rated|stars?)\b/.test(s) &&
        !compare &&
        explicit.min_dish_rating === undefined &&
        explicit.min_rating === undefined)
    )
      return write("What minimum rating between 0 and 5 should I use?");
    if (
      (/\b(budget|spend|rupees|bucks)\b/.test(s) &&
        explicit.budget === undefined) ||
      (/\b(hours?|minutes?|mins?|ghante|ghanta)\b/.test(s) &&
        explicit.max_eta === undefined)
    )
      return write("What limit should I use in rupees or minutes?");
    state.filters = filters;
    if (compare && state.choices?.length) {
      const result = await tool("search_restaurants", filters);
      const score = (d: Dish) =>
        /fastest|quickest/.test(s)
          ? d.eta_minutes
          : /highest rated|best rated/.test(s)
            ? -d.rating
            : /most expensive|priciest/.test(s)
              ? -d.price
              : d.price;
      const options = result.restaurants
        .flatMap((r) =>
          r.dishes.map((d) => ({
            ...d,
            restaurant: r.name,
            cuisine: r.cuisine,
          })),
        )
        .filter(
          (d) =>
            state.choices?.includes(d.id) &&
            d.price * (qty ?? state.quantity ?? 1) + cart.total <=
              Math.min(budget ?? Infinity, cart.budget),
        )
        .sort((a, b) => score(a) - score(b));
      const best = options.filter((d) => score(d) === score(options[0]));
      state.choices = best.map((d) => d.id);
      if (!best.length)
        return write(
          "None of the previous choices fit. Should I search again?",
        );
      if (qty) state.quantity = qty;
      send("choices", best);
      return write(
        best.length > 1
          ? "These options tie. Which one should I add?"
          : best[0].name +
              " costs ₹" +
              best[0].price +
              ". Say add it to review.",
      );
    }
    if (
      (budget !== undefined && budget < 1) ||
      (max_eta !== undefined && max_eta < 1)
    )
      return write("I need a positive budget and delivery time.");
    if (/\b(remove|delete|hata)\b/.test(s)) {
      if (!target || (!words.length && lines.length > 1))
        return write("Which cart item should I remove?");
      const r = await tool("update_cart_item", {
        dish_id: target.id,
        quantity: 0,
      });
      if (!r.items.length) {
        state.filters = {};
        return write("Removed. Your cart is empty.");
      }
      return preview();
    }
    if (
      /^(make (that|it)|change (that|it) to|do kar|one more|add one more$)/.test(
        s,
      ) &&
      !words.length &&
      (qty || s.includes("more"))
    ) {
      if (!last || lines.length !== 1)
        return write(
          hindi
            ? "किस डिश की मात्रा बदलूँ?"
            : "Which dish should I change the quantity of?",
        );
      const n = s.includes("more") ? last.quantity + 1 : qty;
      if (!n || n > 20) return write(errors.QUANTITY_LIMIT);
      if (last.price * n > Math.min(budget ?? Infinity, cart.budget))
        return write(errors.BUDGET_EXCEEDED);
      if (
        (max_eta && last.eta_minutes > max_eta) ||
        allergens?.length ||
        diet
      ) {
        const menu = await tool("get_menu", {
          restaurant_id: last.restaurant_id,
          ...restrictions,
        });
        if (!menu.dishes.some((d) => d.id === last.id))
          return write("That item does not meet the updated restrictions.");
      }
      await tool("update_cart_item", {
        dish_id: last.id,
        quantity: n,
        ...restrictions,
      });
      return preview(restrictions);
    }
    if (/^keep |^change (that|it) to jain/.test(s) && lines.length)
      return preview(restrictions);
    const index = /\b(first|1st|pehla)\b/.test(s)
      ? 0
      : /\b(second|2nd)\b/.test(s)
        ? 1
        : /\b(third|3rd)\b/.test(s)
          ? 2
          : undefined;
    const selected =
      body.pick ??
      (index !== undefined
        ? state.choices?.[index]
        : /^(add|order) (it|that|this)$/.test(s) && state.choices?.length === 1
          ? state.choices[0]
          : undefined);
    if (selected) {
      if (
        filters.min_dish_rating !== undefined ||
        filters.min_rating !== undefined
      ) {
        const options = await tool("search_restaurants", filters);
        if (
          !options.restaurants.some((r) =>
            r.dishes.some((d) => d.id === selected),
          )
        )
          return write(
            "That choice misses the new filters. Should I search again?",
          );
      }
      const isSuggested = state.choices?.includes(selected);
      await tool("add_to_cart", {
        dish_id: selected,
        quantity: qty ?? (isSuggested ? state.quantity : 1) ?? 1,
        ...restrictions,
      });
      return preview();
    }
    if (index !== undefined || /^(add|order) (it|that|this)$/.test(s))
      return write("Which dish do you mean?");
    const swap = /\b(swap|replace|less spicy|instead of)\b/.test(s) && !!last;
    if (!last && /^(swap|replace)/.test(s))
      return write("Which dish do you want to replace?");
    let old: typeof last;
    if (swap) {
      const source = foodWords(s.split(/ for | with /)[0]);
      const matched = lines.filter((d) =>
        source.every((w) => d.name.toLowerCase().includes(w)),
      );
      if (matched.length !== 1)
        return write("Which cart item should I replace?");
      old = matched[0];
    }

    if (swap && old) {
      filters.max_spice = s.includes("less spicy")
        ? old.spice_level - 1
        : filters.max_spice;
      if ((filters.max_spice ?? 0) < 0)
        return write("That dish already has the lowest spice level.");
      delete filters.min_spice;
    }
    const usual = /\busual|favorite|favourite/.test(s);
    const from = s.match(/\bfrom (.+?)(?:,| under| within|$)/)?.[1];
    if (
      !alternative &&
      !words.length &&
      !from &&
      !filters.cuisine &&
      !filters.diet &&
      !filters.budget &&
      !filters.max_eta &&
      !filters.min_spice &&
      !filters.max_spice &&
      !usual &&
      !swap &&
      !/snack|late night|lunch|dinner|breakfast|recommend|suggest|surprise|popular|quick|cheap|fast|vegetarian/.test(
        s,
      )
    )
      return write("What are you craving — a cuisine, a dish, or a budget?");
    if (
      profile.diet !== "nonveg" &&
      /\b(chicken|meat|nonveg|mutton|fish|prawn|crab|seafood)\b/.test(s)
    )
      return write(errors.DIET_CONFLICT);
    const personal = !swap && !words.length && !from && !usual;
    // With at most one term there is no search choice for the CPU model.
    // Reserve the slot for actual streamed narration of a matching result.
    const direct = directCPU(words) && !swap;
    const [memory, condition, ai] = await Promise.all([
      preferences(db, owner),
      personal ? weather(profile.city) : "",
      direct ? undefined : plan(body.text, usage, signal),
    ]);
    if (usual && !memory.dish_id)
      return write(
        "I don’t have a completed favourite yet. What would you like instead?",
      );

    const extracted = foodWords(normalize(ai?.query ?? "")).filter((w) =>
      s.includes(w),
    );
    const terms = alternative
      ? []
      : swap
        ? foodWords(s.split(/ for | with /)[1] ?? "")
        : words.length
          ? words
          : follow
            ? (state.words ?? [])
            : extracted;
    const query = alternative
      ? undefined
      : (extracted.find((w) => terms.includes(w)) ?? terms[0]);
    const n = qty ?? old?.quantity ?? 1;
    if (n < 1 || n > 20) return write(errors.QUANTITY_LIMIT);
    const remaining =
      Math.min(budget ?? Infinity, cart.budget) -
      cart.total +
      (old?.line_total ?? 0);
    if (remaining < n) return write(errors.BUDGET_EXCEEDED);
    const result = await tool("search_restaurants", {
      ...filters,
      query,
      max_price: Math.floor(remaining / n),
    });
    const options = result.restaurants
      .flatMap((r) =>
        r.dishes.map((d) => ({ ...d, restaurant: r.name, cuisine: r.cuisine })),
      )
      .filter(
        (d) =>
          (!from || d.restaurant.toLowerCase().includes(from)) &&
          (!last || last.restaurant_id === d.restaurant_id) &&
          (!old || d.id !== old.id) &&
          (!usual || d.id === memory.dish_id) &&
          terms.every((w) => d.name.toLowerCase().includes(w)),
      );
    const ctx = context(s, condition);
    const score = (d: Dish) =>
      /fast|quick|soon/.test(s) ||
      (ai?.sort === "speed" && !/cheap|lowest/.test(s))
        ? -d.eta_minutes
        : /cheap|least|lowest/.test(s) || ai?.sort === "price"
          ? -d.price
          : ai?.sort === "rating"
            ? d.rating
            : (personal ? ctx.boost(d) : 0) +
              d.rating -
              d.eta_minutes / 150 +
              (d.id === memory.dish_id?.toString() ? 0.3 : 0);
    // Preserve as many requested food terms as possible, then prefer lower cost.
    const relevance = (d: Dish, wanted: string[]) =>
      wanted.filter((term) => d.name.toLowerCase().includes(term)).length;
    const rank = (wanted: string[]) => (a: Dish, b: Dish) =>
      relevance(b, wanted) - relevance(a, wanted) ||
      a.price - b.price ||
      a.id.localeCompare(b.id);
    options.sort(
      alternative
        ? rank(alternative.terms ?? [])
        : (a, b) => score(b) - score(a),
    );
    const picks: typeof options = [];
    for (const option of options) {
      if (!picks.some((p) => p.name === option.name)) picks.push(option);
      if (picks.length === 3) break;
    }
    const top = picks[0];
    if (!top) {
      // A failed search must invalidate ordinal references to older suggestions.
      state.choices = [];
      state.words = [];
      state.quantity = 1;
      state.filters = filters;
      if (
        !alternative &&
        !old &&
        !from &&
        !usual &&
        (filters.cuisine || terms.length)
      ) {
        const broader = { ...filters };
        delete broader.cuisine;
        const candidates = (
          await tool("search_restaurants", { ...broader, max_price: remaining })
        ).restaurants
          .filter((r) => !last || r.id === last.restaurant_id)
          .flatMap((r) => r.dishes)
          .sort((a, b) => a.price - b.price);
        const cheapest = candidates[0];
        const requested = terms.join(" ") || filters.cuisine;
        write(
          `No matching ${requested} in ${profile.city} for ${n} within ₹${remaining}${max_eta ? " and " + max_eta + " minutes" : ""}. `,
        );
        if (!cheapest) {
          if (budget && budget < cart.budget) {
            state.alternative = {
              filters: broader,
              quantity: n,
              terms,
              needsBudget: true,
            };
            return write(
              `I found no other options within those limits. To change the dish and budget, type “Show alternatives under” followed by your new total (up to ₹${cart.budget}). What total should I use?`,
            );
          }
          return write(
            "I found no other options within those limits either. What would you like to change?",
          );
        }
        const count = Math.min(n, Math.floor(remaining / cheapest.price));
        if (count < n)
          write(
            `Even the lowest-priced eligible option costs ₹${cheapest.price * n} for ${n} portions. `,
          );
        const best = candidates
          .filter((d) => d.price * count <= remaining)
          .sort(rank(terms))[0];
        state.alternative = { filters: broader, quantity: count, terms };
        write(
          `${relevance(best, terms) === terms.length && terms.length ? "A smaller order" : "A different option"} is ${count} × ${best.name} for ₹${count * best.price}. Show alternatives for ${count} ${count === 1 ? "portion" : "portions"}?`,
        );
        send("alternative", count);
        return;
      }
    }
    if (!top && n > 1 && !old)
      return write(
        `I couldn’t find ${n} matching portions within ₹${remaining} in ${profile.city}. Would you like fewer portions or a different dish?`,
      );
    if (!top)
      return write(
        `No matching dish ${last ? "at your cart’s restaurant" : "in " + profile.city} within ₹${remaining}${max_eta ? " and " + max_eta + " minutes" : ""} for ${n}. Try a different dish or limit.`,
      );
    state.choices = picks.map((x) => x.id);
    state.filters = filters;
    state.quantity = n;
    state.words = terms;
    if (old) {
      await tool("update_cart_item", {
        dish_id: old.id,
        replacement_id: top.id,
        quantity: n,
        ...restrictions,
      });
      return preview(restrictions);
    }
    const buy =
      /\b(order|add|bring me|get me|buy|deliver|send me|i want|mangwa|kar do)\b/.test(
        s,
      ) &&
      !/\b(don't|do not|don't order|suggest|show|recommend|maybe|would|could i|not sure)\b/.test(
        s,
      );
    async function describe() {
      if (direct) usage.provider = "smol";
      await narrate(top, usage, signal, write);
    }
    if (buy) {
      await tool("add_to_cart", {
        dish_id: top.id,
        quantity: n,
        ...restrictions,
      });
      await describe();
      if (text) write(" ");
      return preview();
    }
    send("choices", picks);
    if (alternative)
      write(`Each option is for ${n} ${n === 1 ? "portion" : "portions"}. `);
    else if (personal) write("For " + ctx.label + " · ");
    await describe();
    if (!usage.streamed)
      write(
        `My pick is ${top.name} at ₹${top.price}. Estimated delivery in ${top.eta_minutes} minutes.`,
      );
    write(hindi ? " कौन सा जोड़ूँ?" : " Which one should I add?");
  }
  try {
    await client.connect(
      new StreamableHTTPClientTransport(
        new URL(`http://127.0.0.1:${port}/mcp`),
        { requestInit: { headers: { Authorization: auth } } },
      ),
    );
    await act();
  } catch (e) {
    delete state.alternative;
    delete state.pending;
    write(
      e instanceof Rejected
        ? (errors[e.message] ??
            "That change could not be made. Check the cart and try again.")
        : "I couldn’t finish that request. Check your cart before trying again.",
    );
  } finally {
    await client.close();
  }
  return {
    text,
    state,
    metrics: { ...usage, calls, ms: Date.now() - started },
  };
}

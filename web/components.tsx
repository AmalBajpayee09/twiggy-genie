import type { Photo } from "./photos.ts";
import { Voice } from "./voice.tsx";
import { useEffect, useRef, useState } from "react";
import {
  Clock3,
  Star,
  Plus,
  Minus,
  ArrowUp,
  Pause,
  Play,
  Bike,
  Check,
  ShoppingBag,
  Sparkles,
  ChevronRight,
} from "lucide-react";
import { cuisines, type Pick, type Order, type Data } from "./api.ts";
import type { ChatRequest } from "../src/genie.ts";
export type Ask = (text: string, extra?: Partial<ChatRequest>) => void;
export function Logo() {
  return (
    <svg
      width="44"
      height="44"
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M3 23c0 12 9 19 20 19 10 0 18-6 20-17l-6 1c-8 4-19 5-34-3Z"
      />
      <path
        d="M8 22c7-4 21-4 28-1M16 44h14"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path
        fill="currentColor"
        d="M23 1c1 6 3 9 9 10-6 1-8 3-9 8-1-5-3-7-9-8 6-1 8-4 9-10Zm14 10c.5 4 2 5.5 6 6-4 .5-5.5 2-6 6-.5-4-2-5.5-6-6 4-.5 5.5-2 6-6Z"
      />
    </svg>
  );
}
export function Art({ opening }: { opening: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [motion, set] = useState(
    !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    let live = true;
    let end: (() => void) | undefined;
    // Keep WebGL setup off the main thread's critical path during the intro.
    if (motion && !opening)
      import("./scene.ts")
        .then((m) => {
          if (live && ref.current) end = m.garnish(ref.current);
        })
        .catch(() => {});
    return () => {
      live = false;
      end?.();
    };
  }, [motion, opening]);
  return (
    <div className={motion ? "art playing" : "art"}>
      <div className="orbit">
        <div className="aura" aria-hidden="true" />
      </div>
      <img src="/hero.webp" alt="Steaming paneer biryani with fresh mint" />
      <div className="steam" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <canvas hidden={!motion} ref={ref} />
      <button
        type="button"
        aria-label={motion ? "Pause animation" : "Play animation"}
        className="icon motion"
        onClick={() => set(!motion)}
      >
        {motion ? <Pause size={13} /> : <Play size={13} />}
      </button>
    </div>
  );
}
export function Composer({ ask, busy }: { ask: Ask; busy: boolean }) {
  const [value, set] = useState("");
  const [dictated, dictate] = useState(false);
  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
        if (!value.trim()) {
          e.currentTarget.querySelector("input")?.focus();
          return;
        }
        ask(value.trim(), dictated ? { dictated: true } : {});
        dictate(false);
        set("");
      }}
    >
      <Sparkles size={22} />
      <input
        aria-label="Message Genie"
        maxLength={500}
        autoComplete="off"
        placeholder="Tell Genie what you’re craving…"
        value={value}
        onChange={(e) => set(e.target.value)}
      />
      <Voice
        busy={busy}
        set={(v) => {
          set(v);
          dictate(true);
        }}
      />
      <button type="submit" aria-label="Send message" disabled={busy}>
        {busy ? <span className="spin" /> : <ArrowUp size={24} />}
      </button>
    </form>
  );
}
export function Food({ cuisine, photo }: { cuisine: string; photo?: Photo }) {
  if (photo) {
    const { sheet, tile } = photo;
    // Center each square tile within a 16:10 card, with a small bleed margin.
    return (
      <div
        aria-hidden="true"
        className="food"
        style={{
          backgroundImage: `url("/menu/${sheet}.webp")`,
          backgroundPosition: `${[1.2, 50, 98.8][tile % 3]}% ${[8.4, 50, 91.6][Math.floor(tile / 3)]}%`,
        }}
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className={`food tile${cuisines.indexOf(cuisine)}`}
    />
  );
}
export function DishCard({
  item,
  photo,
  ask,
  busy,
}: {
  item: Pick;
  photo: Photo | undefined;
  ask: Ask;
  busy: boolean;
}) {
  return (
    <div className="dish">
      <Food cuisine={item.cuisine} photo={photo} />
      <div className="dishbody">
        <small className="rating">
          <Star size={12} fill="currentColor" />
          {item.rating} <Clock3 size={13} />
          {item.eta_minutes} min
        </small>
        <h3>{item.name}</h3>
        <small>{item.restaurant}</small>
        <p>
          {item.jain_friendly ? "Jain · " : ""}
          {item.veg_type} · Spice {item.spice_level}/5
        </p>
        <small>
          {item.allergens.length
            ? "Contains " + item.allergens.join(", ").replaceAll("_", " ")
            : "No listed allergens"}
        </small>
        <div className="between">
          <b>₹{item.price}</b>
          <button
            type="button"
            className="chip add"
            disabled={busy}
            onClick={() => ask("Add " + item.name, { pick: item.id })}
          >
            <Plus size={15} /> Add
          </button>
        </div>
      </div>
    </div>
  );
}
export function Cart({
  cart,
  busy,
  ask,
  preview,
}: {
  cart?: Data<"view_cart">;
  busy: boolean;
  ask: Ask;
  preview: boolean;
}) {
  return (
    <aside className="cart panel">
      <div className="between">
        <h2>Your cart</h2>
        <ShoppingBag size={22} />
      </div>
      {!cart?.items.length ? (
        <>
          <p>
            {cart
              ? "Your next meal starts here. Choose a dish or ask Genie."
              : "This cart needs attention. Check your profile or clear the cart."}
          </p>
          {!cart && (
            <button
              type="button"
              className="link"
              onClick={() => ask("Clear cart")}
            >
              Clear cart
            </button>
          )}
        </>
      ) : (
        <>
          {cart.items.map((d) => (
            <div className="cartline" key={d.id}>
              <div className="between">
                <strong>{d.name}</strong>
                <b>₹{d.line_total}</b>
              </div>
              <div className="between">
                <small>₹{d.price} each</small>
                <div className="adjust">
                  {[-1, 1].map((n) => (
                    <button
                      type="button"
                      key={n}
                      disabled={busy || d.quantity + n > 20}
                      aria-label={(n < 0 ? "Decrease " : "Increase ") + d.name}
                      onClick={() =>
                        ask(`${d.name} × ${d.quantity + n}`, {
                          edit: { dish_id: d.id, quantity: d.quantity + n },
                        })
                      }
                    >
                      {n < 0 ? <Minus size={14} /> : <Plus size={14} />}
                    </button>
                  ))}
                  <span>{d.quantity}</span>
                </div>
              </div>
            </div>
          ))}
          <div className="between">
            <h3>Total</h3>
            <h3>₹{cart.total}</h3>
          </div>
          <meter
            min="0"
            max={cart.budget}
            value={cart.total}
            aria-label="Cart budget"
          />
          <small>
            ₹{cart.budget - cart.total} left of ₹{cart.budget} ·{" "}
            {cart.eta_minutes} min
          </small>
          {!preview && (
            <button
              type="button"
              disabled={busy}
              className="primary wide"
              onClick={() => ask("Review cart")}
            >
              Review order
              <ChevronRight size={16} />
            </button>
          )}
          <button
            type="button"
            className="link"
            disabled={busy}
            onClick={() => ask("Clear cart")}
          >
            Clear cart
          </button>
        </>
      )}
    </aside>
  );
}
const stages = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];
export const active = (o: Order) =>
  !["CANCELLED", "DELIVERED"].includes(o.status);
function Delivery({ step }: { step: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef(step);
  useEffect(() => {
    stage.current = step;
  }, [step]);
  useEffect(() => {
    let on = true,
      stop: (() => void) | undefined;
    import("./delivery.ts")
      .then((m) => {
        if (on && canvas.current)
          stop = m.city(canvas.current, () => stage.current);
      })
      .catch(() => {});
    return () => {
      on = false;
      stop?.();
    };
  }, []);
  return (
    <canvas
      className="city"
      ref={canvas}
      aria-label="Illustrative delivery route, not a GPS location"
    />
  );
}
export function Tracking({
  order: o,
  cancel,
}: {
  order: Order;
  cancel: (id: string) => void;
}) {
  const step = stages.indexOf(o.status);
  return (
    <section className="panel tracking">
      <div className="between">
        <div className="eyebrow">
          <Bike size={19} /> {o.status.replaceAll("_", " ")}
        </div>
        <b>₹{o.receipt.total}</b>
      </div>
      <h3>
        {o.receipt.items.map((d) => d.name + " × " + d.quantity).join(", ")}
      </h3>
      <small>
        {new Date(o.placed_at).toLocaleString("en-IN")} · {o.receipt.address}
      </small>
      {active(o) && <Delivery step={step} />}
      {step >= 0 && (
        <div className="steps">
          {stages.map((name, i) => (
            <div key={name} className={i <= step ? "reached" : ""}>
              <i>{i <= step && <Check size={11} />}</i>
              <span>
                {
                  ["Placed", "Accepted", "Cooking", "On the way", "Delivered"][
                    i
                  ]
                }
              </span>
            </div>
          ))}
        </div>
      )}
      <div className="between">
        <small>Simulated order · #{o.order_id.slice(0, 7)}</small>
        {step >= 0 && step < 2 && (
          <button
            type="button"
            className="link"
            onClick={() => cancel(o.order_id)}
          >
            Cancel order
          </button>
        )}
      </div>
    </section>
  );
}

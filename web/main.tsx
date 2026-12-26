import { withPhotos } from "./photos.ts";
import { Group } from "./group.tsx";
import { Users } from "lucide-react";
import { speak } from "./voice.tsx";
import { createRoot } from "react-dom/client";
import { useCallback, useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Clock3,
  Flame,
  MapPin,
  ShoppingBag,
  Sparkles,
  UserRound,
  X,
  Search,
  RotateCcw,
  Star,
  Utensils,
  ReceiptText,
  ChevronRight,
} from "lucide-react";
import {
  api,
  readError,
  waitForKitchen,
  stream,
  trace,
  cuisines,
  type Data,
  type Turn,
  type Pick,
  type Memory,
  type Profile,
  type Order,
  type Menu,
  type Snapshot,
} from "./api.ts";
import {
  Art,
  Cart,
  Composer,
  DishCard,
  Food,
  Logo,
  Tracking,
  active,
  type Ask,
} from "./components.tsx";
import { Account } from "./account.tsx";
import type { ChatRequest } from "../src/genie.ts";
import type { Tool } from "../src/contracts.ts";
import "./style.css";
import { Overture, Journey, shouldShowIntro } from "./story.tsx";
import "./cinema.css";
type Preview = Data<"preview_order"> & { high_value_ack?: string };
const initial: Profile = {
  name: "Guest",
  city: "Bengaluru",
  diet: "veg",
  budget: 700,
  address: "Bengaluru",
  lat: 12.9716,
  lng: 77.5946,
  allergens: [],
};
const nav = ["Genie", "Discover", "Orders", "Group"];
function App() {
  const [opening, setOpening] = useState(shouldShowIntro);
  const dismissIntro = useCallback(() => setOpening(false), []);
  const [page, go] = useState(
      location.hash.startsWith("#join=") ? "Group" : "Genie",
    ),
    [dialog, open] = useState(""),
    [profile, setProfile] = useState(initial),
    [member, setMember] = useState(false);
  const [hosted, setHosted] = useState(false);
  const [busy, setBusy] = useState(false),
    [warming, setWarming] = useState(false),
    [ready, setReady] = useState(false),
    [error, fail] = useState(""),
    [cart, setCart] = useState<Data<"view_cart">>(),
    [preview, show] = useState<Preview>();
  const [orders, setOrders] = useState<Order[]>([]),
    [memory, learn] = useState<Memory>(),
    [turns, log] = useState<Turn[]>([]);
  const [menus, setMenus] = useState<Menu[]>([]),
    [query, search] = useState(""),
    [menu, choose] = useState<Menu>(),
    [online, setOnline] = useState(false);
  const bottom = useRef<HTMLDivElement>(null),
    rail = useRef<HTMLDivElement>(null);
  const recent = orders[0],
    running = orders.filter(active);
  const liveCart = !!cart?.items.length;
  const sync = useCallback(async () => {
    await Promise.all([
      api<{ email: string; profile: Profile }>("profile").then((u) => {
        setMember(!!u.email);
        setProfile({
          ...u.profile,
          name: u.email
            ? u.profile.name
            : u.profile.name === "Evaluator"
              ? "Guest"
              : u.profile.name,
        });
      }),
      api<Data<"view_cart">>("commerce/view_cart", {})
        .then(setCart)
        .catch(() => setCart(undefined)),
      api<Snapshot>("genie").then((s) => {
        setHosted(s.hosted);
        log(s.turns.map((t) => ({ ...t, id: crypto.randomUUID() })));
        learn(s.memory);
        setOrders(s.orders);
      }),
      api<Data<"search_restaurants">>("commerce/search_restaurants", {}).then(
        (r) => setMenus(r.restaurants),
      ),
    ]);
    choose(undefined);
    show(undefined);
    search("");
  }, []);
  useEffect(() => {
    const c = new AbortController();
    const notice = setTimeout(() => setWarming(true), 2400);
    async function start() {
      try {
        await waitForKitchen(c.signal);
        if (c.signal.aborted) return;
        if (!sessionStorage.getItem("token")) {
          const { diet, allergens, city, budget } = initial;
          const r = await api<{ token: string }>("eval/token", {
            diet,
            allergens,
            city,
            budget,
          });
          sessionStorage.setItem("token", r.token);
        }
        await sync();
        clearTimeout(notice);
        setReady(true);
        while (!c.signal.aborted) {
          try {
            await stream("live", undefined, c.signal, (k, v) => {
              if (k === "orders") {
                setOnline(true);
                setOrders(v as Order[]);
              }
            });
          } catch {}
          if (c.signal.aborted) break;
          setOnline(false);
          await new Promise((r) => setTimeout(r, 2500));
        }
      } catch (e) {
        fail(readError(e));
      }
    }
    start();
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") open("");
    };
    window.addEventListener("keydown", close);
    return () => {
      clearTimeout(notice);
      c.abort();
      window.removeEventListener("keydown", close);
    };
  }, [sync]);
  useEffect(() => {
    if (recent?.status === "DELIVERED")
      api<Snapshot>("genie")
        .then((r) => learn(r.memory))
        .catch(() => {});
  }, [recent?.status]);
  useEffect(() => {
    if (error && ready) {
      const id = setTimeout(() => fail(""), 5000);
      return () => clearTimeout(id);
    }
  }, [error, ready]);
  useEffect(() => {
    if (page === "Chat" && (turns.length || preview || recent?.status))
      bottom.current?.scrollIntoView({ block: "nearest" });
  }, [turns, preview, page, recent?.status]);
  function route(p: string) {
    go(p);
    open("");
    choose(undefined);
    search("");
    window.scrollTo(0, 0);
  }
  const ask: Ask = async (text, extra = {}) => {
    if (busy || !ready) return;
    const req: ChatRequest = { text, ...extra };
    if (preview)
      req.proof = {
        confirmation_id: preview.confirmation_id,
        high_value_ack: preview.high_value_ack,
      };
    setBusy(true);
    if (!extra.dictated) show(undefined);
    open("");
    go("Chat");
    if (page !== "Chat") window.scrollTo(0, 0);
    let current: Turn = {
      id: crypto.randomUUID(),
      question: text,
      answer: "",
      trace: [],
    };
    log((t) => [...t, current]);
    const c = new AbortController(),
      timer = setTimeout(() => c.abort(), 42000);
    try {
      await stream("genie", req, c.signal, (event, value) => {
        if (event === "tool" && extra.dictated) show(undefined);
        if (event === "tool")
          current = {
            ...current,
            trace: [...(current.trace ?? []), value as Tool],
          };
        if (event === "delta")
          current = { ...current, answer: current.answer + value };
        if (event === "alternative")
          current = { ...current, alternative: Number(value) };
        if (event === "choices")
          current = { ...current, items: value as Pick[] };
        if (event === "preview") show(value as Preview);
        if (event === "challenge" && preview)
          show({ ...preview, high_value_ack: String(value) });
        if (event === "order") {
          const o = value as Order;
          setOrders((a) => [o, ...a.filter((x) => x.order_id !== o.order_id)]);
        }
        if (event === "failure") throw Error(String(value));
        if (event === "done")
          current = {
            ...current,
            mode: (
              {
                local: "Local Qwen",
                smol: "Server · SmolLM2",
                groq: "Groq · GPT-OSS",
                unavailable: "Basic mode · model offline",
                rules: "Guided action",
              } as Record<string, string>
            )[(value as { provider: string }).provider],
          };
        log((t) => [...t.slice(0, -1), current]);
      });
      speak(current.answer);
      if (!current.mode)
        throw Error("Reply interrupted. Review your cart before retrying.");
    } catch (e) {
      fail(readError(e));
    } finally {
      clearTimeout(timer);
      await api<Data<"view_cart">>("commerce/view_cart", {})
        .then(setCart)
        .catch(() => setCart(undefined));
      setBusy(false);
    }
  };
  async function cancel(id: string) {
    try {
      const order = await api<Order>("commerce/cancel_order", { order_id: id });
      setOrders((a) => a.map((o) => (o.order_id === id ? order : o)));
    } catch (e) {
      fail(readError(e));
    }
  }
  async function reset() {
    if (busy) return;
    try {
      await api("genie", undefined, "DELETE");
      log([]);
      show(undefined);
      route("Genie");
    } catch (e) {
      fail(readError(e));
    }
  }
  const list = menus
    .map((m) => ({
      ...m,
      dishes: m.dishes.filter((d) =>
        [m.cuisine, m.name, d.name].some((n) =>
          n.toLowerCase().includes(query.toLowerCase()),
        ),
      ),
    }))
    .filter((m) => m.dishes.length);
  const cartBox = (
    <Cart
      cart={cart}
      ask={ask}
      busy={busy}
      preview={page === "Chat" && !!preview}
    />
  );
  const disabled = !ready || busy;
  const prompts = [
    ["Something spicy", "Suggest something spicy under ₹300"],
    ["Quick bites", "Suggest a quick meal within 30 minutes"],
    ["Surprise me", "Surprise me with a recommendation"],
  ];
  return (
    <>
      {opening && <Overture dismiss={dismissIntro} />}
      <header>
        <div className="wrap top">
          <button
            type="button"
            className="brand"
            onClick={() => route("Genie")}
          >
            <Logo />
            <span>
              Twiggy <em>Genie</em>
            </span>
          </button>
          <nav>
            {nav.map((n, i) => (
              <button
                type="button"
                key={n}
                className={
                  page === n || (i === 0 && page === "Chat") ? "selected" : ""
                }
                onClick={() =>
                  route(!i && turns.length && page !== "Chat" ? "Chat" : n)
                }
              >
                {i === 0 ? (
                  <Sparkles />
                ) : i === 1 ? (
                  <Utensils />
                ) : i === 3 ? (
                  <Users />
                ) : (
                  <ReceiptText />
                )}
                {n}
                {i === 2 && running.length > 0 && <i className="dot" />}
              </button>
            ))}
          </nav>
          <div className="right">
            <button
              type="button"
              className="location"
              onClick={() => open("profile")}
            >
              <MapPin />
              {profile.city}
              <ChevronDown size={14} />
            </button>
            <button
              type="button"
              className="icon bag"
              aria-label="Open cart"
              onClick={() => open("cart")}
            >
              <ShoppingBag />
              {liveCart && (
                <b>{cart.items.reduce((n, d) => n + d.quantity, 0)}</b>
              )}
            </button>
            <button
              type="button"
              className="signin"
              aria-label={member ? "My account" : "Sign in"}
              onClick={() => open(member ? "profile" : "login")}
            >
              <UserRound />
              <span>{member ? profile.name.split(" ")[0] : "Sign in"}</span>
            </button>
          </div>
        </div>
      </header>
      {warming && !ready && !error && (
        <div className="toast" role="status">
          Waking the kitchen. You can type while we connect.
        </div>
      )}
      {error && (
        <div role="alert" className="toast">
          {error}{" "}
          {!ready && (
            <button type="button" onClick={() => location.reload()}>
              Retry
            </button>
          )}
        </div>
      )}
      <main key={page} className="wrap">
        {page === "Genie" && (
          <>
            <section className="hero">
              <Art opening={opening} />
              <div className="intro">
                <div className="eyebrow">
                  <span className="streak" />
                  Your AI food concierge
                </div>
                <h1>
                  What are you
                  <br />
                  <em>craving?</em>
                  <Sparkles size={44} />
                </h1>
                <p>
                  Tell me your mood, budget or cravings. <br />
                  {hosted
                    ? "Search powered by Groq. Use demo details only."
                    : "I’ll find the food and handle the rest."}
                </p>
                <Composer ask={ask} busy={disabled} />
                <div className="chips prompts">
                  {prompts.map(([label, message], i) => (
                    <button
                      type="button"
                      key={label}
                      disabled={disabled}
                      onClick={() => ask(message)}
                    >
                      {i === 0 ? (
                        <Flame />
                      ) : i === 1 ? (
                        <Clock3 />
                      ) : (
                        <Sparkles />
                      )}
                      {label}
                    </button>
                  ))}
                </div>
                {memory?.usual && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => ask("Suggest my usual")}
                  >
                    Your usual · {memory.usual}
                    <ArrowUpRight />
                  </button>
                )}
                {turns.length > 0 && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => route("Chat")}
                  >
                    Resume conversation <ArrowRight />
                  </button>
                )}
              </div>
            </section>
            <section className="strip">
              <div className="between">
                <h2>Explore by cuisine</h2>
                <div className="row">
                  <button
                    type="button"
                    className="icon"
                    aria-label="Previous cuisines"
                    onClick={() => rail.current?.scrollBy({ left: -420 })}
                  >
                    <ArrowLeft />
                  </button>
                  <button
                    type="button"
                    className="icon"
                    aria-label="Next cuisines"
                    onClick={() => rail.current?.scrollBy({ left: 420 })}
                  >
                    <ArrowRight />
                  </button>
                </div>
              </div>
              <div className="rail" ref={rail}>
                {cuisines.map((name) => (
                  <button
                    type="button"
                    key={name}
                    onClick={() => {
                      route("Discover");
                      search(name);
                    }}
                  >
                    <Food cuisine={name} />
                    <span>
                      {name}
                      <ArrowUpRight size={17} />
                    </span>
                  </button>
                ))}
              </div>
            </section>
            <Journey
              act={(i) => {
                if (i === 0) {
                  document
                    .querySelector<HTMLInputElement>(".composer input")
                    ?.focus();
                } else route(i === 1 ? "Discover" : "Orders");
              }}
            />
          </>
        )}
        {page === "Chat" && (
          <div className="workspace">
            <section className="conversation">
              <div className="between">
                <h2>
                  <Sparkles /> Ask Genie
                </h2>
                <button
                  type="button"
                  className="link"
                  disabled={busy}
                  onClick={reset}
                >
                  <RotateCcw />
                  New chat
                </button>
              </div>
              <div className="transcript" aria-live="polite">
                {hosted && (
                  <small>
                    Groq processes search messages. Use demo details only.
                  </small>
                )}
                {turns.map((t) => (
                  <div
                    className="turn"
                    aria-busy={busy && t === turns.at(-1)}
                    key={t.id}
                  >
                    <div className="bubble">{t.question}</div>
                    <div className="answer">
                      <Logo />
                      <div>
                        <strong>Genie</strong> <small>{t.mode}</small>
                        {t.trace?.length ? (
                          <div className="trace">
                            {Array.from(new Set(t.trace)).map((k) => (
                              <span key={k}>{trace[k]}</span>
                            ))}
                          </div>
                        ) : null}
                        <p>{t.answer || "Thinking…"}</p>
                        {t.answer?.includes("(MET Norway)") && (
                          <small>
                            Hourly forecast summarized from{" "}
                            <a
                              href="https://api.met.no/weatherapi/locationforecast/2.0/documentation"
                              target="_blank"
                              rel="noreferrer"
                            >
                              MET Norway
                            </a>{" "}
                            ·{" "}
                            <a
                              href="https://creativecommons.org/licenses/by/4.0/"
                              target="_blank"
                              rel="noreferrer"
                            >
                              CC BY 4.0
                            </a>
                          </small>
                        )}
                      </div>
                    </div>
                    {t === turns.at(-1) && t.alternative && (
                      <button
                        type="button"
                        className="chip"
                        disabled={busy}
                        onClick={() => ask("Show alternatives")}
                      >
                        Show alternatives for {t.alternative}{" "}
                        <ArrowRight size={16} />
                      </button>
                    )}
                    {t === turns.at(-1) && t.items && (
                      <div className="cards">
                        {withPhotos(t.items, (d) => d.name).map(
                          ({ item, photo }) => (
                            <DishCard
                              photo={photo}
                              key={item.id}
                              item={item}
                              ask={ask}
                              busy={busy}
                            />
                          ),
                        )}
                      </div>
                    )}
                  </div>
                ))}
                {preview && (
                  <section className="panel receipt">
                    <div className="between">
                      <h3>
                        {preview.high_value_ack
                          ? "Confirm again"
                          : "Order preview"}
                      </h3>
                      <strong>₹{preview.total}</strong>
                    </div>
                    {preview.items.map((d) => (
                      <p className="between" key={d.id}>
                        <span>
                          {d.quantity} × {d.name}
                        </span>
                        <span>₹{d.line_total}</span>
                      </p>
                    ))}
                    <p>
                      {preview.address} · ~{preview.eta_minutes} min · Fees ₹0
                    </p>
                    <small>
                      {preview.diet} ·{" "}
                      {preview.allergens.length
                        ? "Excludes " + preview.allergens.join(", ")
                        : "No exclusions"}{" "}
                      · Valid until{" "}
                      {new Date(preview.expires_at).toLocaleTimeString("en-IN")}
                    </small>
                    <div className="row">
                      <button
                        type="button"
                        className="primary"
                        disabled={busy}
                        onClick={() => ask("Yes")}
                      >
                        {preview.high_value_ack
                          ? "Confirm again"
                          : "Yes, place order"}{" "}
                        · ₹{preview.total}
                      </button>
                      <button
                        type="button"
                        className="chip"
                        disabled={busy}
                        onClick={() => ask("No")}
                      >
                        Not now
                      </button>
                    </div>
                  </section>
                )}
                {recent && <Tracking order={recent} cancel={cancel} />}
                <div ref={bottom} />
              </div>
              <Composer ask={ask} busy={disabled} />
              <button
                type="button"
                className="link prefs"
                onClick={() => open("profile")}
              >
                {profile.diet} · ₹{profile.budget} limit ·{" "}
                {profile.allergens.length} allergens excluded <ChevronRight />
              </button>
            </section>
            {cartBox}
          </div>
        )}
        {page === "Group" && ready && <Group profile={profile} />}
        {page === "Discover" && (
          <section className="subpage">
            <div className="eyebrow">
              <MapPin size={16} />
              {profile.city} · {profile.diet}
            </div>
            <div className="between">
              <h2>{menu?.name ?? "Discover"}</h2>
              <button
                type="button"
                className="link"
                onClick={() => open("profile")}
              >
                Preferences <ChevronRight />
              </button>
            </div>
            {menu ? (
              <>
                <button
                  type="button"
                  className="link"
                  onClick={() => choose(undefined)}
                >
                  <ArrowLeft />
                  Back to results
                </button>
                <div className="grid">
                  {withPhotos(menu.dishes, (d) => d.name).map(
                    ({ item: d, photo }) => (
                      <DishCard
                        photo={photo}
                        key={d.id}
                        item={{
                          ...d,
                          restaurant: menu.name,
                          cuisine: menu.cuisine,
                        }}
                        ask={ask}
                        busy={disabled}
                      />
                    ),
                  )}
                </div>
              </>
            ) : (
              <>
                <label className="search">
                  <Search size={19} />
                  <input
                    aria-label="Search food"
                    placeholder="Search dishes, cuisines or restaurants"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  {query && (
                    <button
                      type="button"
                      className="icon"
                      onClick={() => search("")}
                    >
                      <X />
                    </button>
                  )}
                </label>
                <small>
                  Open kitchens · Within ₹{profile.budget} · Photos illustrate
                  cuisines
                </small>
                {!ready ? (
                  <div className="skeleton" />
                ) : !list.length ? (
                  <p>
                    No matches for this search and profile. Try another cuisine.
                  </p>
                ) : (
                  <div className="grid">
                    {withPhotos(list, (m) => m.dishes[0].name).map(
                      ({ item: m, photo }) => (
                        <button
                          type="button"
                          key={m.id}
                          className="dish restaurant"
                          onClick={() => choose(m)}
                        >
                          <Food cuisine={m.cuisine} photo={photo} />
                          <div className="dishbody">
                            <div className="between">
                              <h3>{m.name}</h3>
                              <small className="rating">
                                <Star size={13} />
                                {m.rating}
                              </small>
                            </div>
                            <p>
                              {m.cuisine} · {m.distance_km} km
                            </p>
                            <small>
                              From ₹{Math.min(...m.dishes.map((d) => d.price))}{" "}
                              ·{" "}
                              {Math.min(...m.dishes.map((d) => d.eta_minutes))}{" "}
                              min+
                            </small>
                          </div>
                        </button>
                      ),
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        )}
        {page === "Orders" && (
          <section className="subpage orders">
            <div className="eyebrow">
              <i className="dot" />
              {online ? "Live updates" : "Reconnecting…"}
            </div>
            <h2>Your orders</h2>
            {!orders.length && (
              <>
                <p>No simulated orders yet.</p>
                <button
                  type="button"
                  className="primary"
                  onClick={() => route("Genie")}
                >
                  Find a meal <ArrowRight />
                </button>
              </>
            )}
            {orders.map((o) => (
              <Tracking key={o.order_id} order={o} cancel={cancel} />
            ))}
          </section>
        )}
      </main>
      {page !== "Chat" && (
        <footer className="wrap between">
          <small>Simulated ordering · No payments</small>
          <button
            type="button"
            className="link"
            onClick={() => open("profile")}
          >
            {profile.diet} · ₹{profile.budget} budget <ChevronRight />
          </button>
        </footer>
      )}
      {dialog === "cart" ? (
        <div className="overlay">
          <div className="modal compact">
            <button
              type="button"
              className="icon exit"
              aria-label="Close"
              onClick={() => open("")}
            >
              <X />
            </button>
            {cartBox}
          </div>
        </div>
      ) : (
        dialog && (
          <Account
            profile={profile}
            memory={memory}
            member={member}
            start={dialog}
            close={() => open("")}
            refresh={sync}
          />
        )
      )}
    </>
  );
}
createRoot(document.getElementById("root") as HTMLElement).render(<App />);

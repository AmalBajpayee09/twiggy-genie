import { useState } from "react";
import { X, ChevronRight, LogOut } from "lucide-react";
import {
  api,
  clearAccountSession,
  cities,
  readError,
  type Profile,
  type Memory,
} from "./api.ts";
type Props = {
  profile: Profile;
  memory?: Memory;
  member: boolean;
  start: string;
  close: () => void;
  refresh: () => Promise<void>;
};
export function Account({
  profile,
  memory,
  member,
  start,
  close,
  refresh,
}: Props) {
  const [mode, setMode] = useState(start);
  const [data, setData] = useState({ ...profile, estimated: undefined });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const edit = mode === "profile";
  const register = mode === "signup";
  async function save(form: FormData) {
    setBusy(true);
    setError("");
    try {
      const credentials = {
        email: form.get("email"),
        password: form.get("password"),
      };
      if (edit) {
        await api("profile", data, "PUT");
        await refresh();
        close();
      } else {
        const r = await api<{ token: string }>(
          register ? "auth/signup" : "auth/login",
          { ...credentials, ...(register ? { profile: data } : {}) },
        );
        const previous = sessionStorage.getItem("token");
        if (previous) await api("auth/logout", {}).catch(() => {});
        clearAccountSession();
        sessionStorage.setItem("token", r.token);
        location.reload();
      }
    } catch (e) {
      setError(readError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="overlay">
      <section className="modal" aria-label="Account">
        <button
          type="button"
          className="icon exit"
          aria-label="Close"
          onClick={close}
        >
          <X />
        </button>
        <div className="eyebrow">
          {member ? "YOUR ACCOUNT" : "TWIGGY GENIE"}
        </div>
        <h2>
          {edit
            ? "Food preferences"
            : register
              ? "Create account"
              : "Welcome back"}
        </h2>
        {!member && edit && (
          <p>
            Guest session · Sign in for a persistent profile. Your guest cart
            stays separate.
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save(new FormData(e.currentTarget));
          }}
        >
          {!edit && (
            <>
              <label>
                Email
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                />
              </label>
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  autoComplete={register ? "new-password" : "current-password"}
                  minLength={12}
                  placeholder="At least 12 characters"
                  required
                />
              </label>
            </>
          )}
          {(edit || register) && (
            <>
              <div className="formgrid">
                <label>
                  Name
                  <input
                    required
                    maxLength={120}
                    value={data.name}
                    onChange={(e) => setData({ ...data, name: e.target.value })}
                  />
                </label>
                <label>
                  Delivery city
                  <select
                    value={data.city}
                    onChange={(e) => {
                      const city = e.target.value;
                      setData({
                        ...data,
                        city,
                        address: city,
                        lat: cities[city][0],
                        lng: cities[city][1],
                      });
                    }}
                  >
                    {Object.keys(cities).map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Diet
                  <select
                    value={data.diet}
                    onChange={(e) => setData({ ...data, diet: e.target.value })}
                  >
                    {["veg", "jain", "eggetarian", "nonveg"].map((d) => (
                      <option value={d} key={d}>
                        {d === "nonveg"
                          ? "Non-veg"
                          : d === "veg"
                            ? "Vegetarian"
                            : d}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Budget (₹)
                  <input
                    required
                    type="number"
                    min={1}
                    max={1000000}
                    value={data.budget || ""}
                    onChange={(e) =>
                      setData({ ...data, budget: Number(e.target.value) })
                    }
                  />
                </label>
              </div>
              <label>
                Address
                <input
                  maxLength={300}
                  required
                  value={data.address}
                  onChange={(e) =>
                    setData({ ...data, address: e.target.value })
                  }
                />
              </label>
              <details>
                <summary>Delivery coordinates · city centre by default</summary>
                <div className="formgrid">
                  {(["lat", "lng"] as const).map((k) => (
                    <label key={k}>
                      {k === "lat" ? "Latitude" : "Longitude"}
                      <input
                        type="number"
                        step="any"
                        min={k === "lat" ? -90 : -180}
                        max={k === "lat" ? 90 : 180}
                        required
                        defaultValue={data[k]}
                        key={data.city}
                        onChange={(e) =>
                          setData({ ...data, [k]: Number(e.target.value) })
                        }
                      />
                    </label>
                  ))}
                </div>
              </details>
              <fieldset>
                <legend>Allergens to exclude</legend>
                <div className="chips">
                  {[
                    "peanut",
                    "tree_nut",
                    "dairy",
                    "egg",
                    "gluten",
                    "soy",
                    "shellfish",
                  ].map((a) => (
                    <button
                      type="button"
                      key={a}
                      aria-pressed={data.allergens.includes(a)}
                      onClick={() =>
                        setData({
                          ...data,
                          allergens: data.allergens.includes(a)
                            ? data.allergens.filter((x) => x !== a)
                            : [...data.allergens, a],
                        })
                      }
                    >
                      {a.replace("_", " ")}
                    </button>
                  ))}
                </div>
              </fieldset>
              <small>
                Filters use menu tags. Cross-contact cannot be verified.
              </small>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="primary wide" disabled={busy}>
            {edit
              ? "Save preferences"
              : register
                ? "Create account"
                : "Sign in"}
            <ChevronRight size={17} />
          </button>
        </form>
        {!member && (
          <button
            type="button"
            className="link"
            onClick={() => {
              setMode(edit || register ? "login" : "signup");
              setError("");
            }}
          >
            {edit
              ? "Sign in or create an account"
              : register
                ? "Already registered? Sign in"
                : "New here? Create an account"}
          </button>
        )}
        {edit && memory && (
          <section className="memory">
            <h3>Preference memory</h3>
            <p>
              {memory.enabled
                ? memory.count
                  ? `${memory.usual} · ${memory.restaurant} · ${memory.cuisine} · spice ${memory.spice}/5 · ${memory.meal} · usually ₹${memory.typical}`
                  : "Complete a delivery to learn your usual."
                : "Learning is off."}
            </p>
            <div className="row">
              {[memory.enabled ? "Disable" : "Enable", "Reset"].map(
                (action, i) => (
                  <button
                    type="button"
                    key={action}
                    className="chip"
                    onClick={async () => {
                      try {
                        await api(
                          "memory",
                          {
                            enabled: i ? memory.enabled : !memory.enabled,
                            reset: i === 1,
                          },
                          "PUT",
                        );
                        await refresh();
                      } catch (e) {
                        setError(readError(e));
                      }
                    }}
                  >
                    {action}
                  </button>
                ),
              )}
            </div>
          </section>
        )}
        {edit && (
          <button
            type="button"
            className="link"
            onClick={async () => {
              await api("auth/logout", {}).catch(() => {});
              clearAccountSession();
              location.reload();
            }}
          >
            <LogOut size={16} /> {member ? "Sign out" : "End guest session"}
          </button>
        )}
      </section>
    </div>
  );
}

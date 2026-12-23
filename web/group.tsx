import { useState, useEffect, useRef } from "react";
import { api, readError, type Profile, type Data } from "./api.ts";
type Party = {
  id: string;
  version: number;
  host: boolean;
  city: string;
  total: number;
  budget: number;
  expires: string;
  placed?: boolean;
  unchanged?: boolean;
  people: {
    name: string;
    me: boolean;
    cost: number;
    lines: { dish: string; name: string; quantity: number; cost: number }[];
  }[];
  menus: {
    name: string;
    dishes: { name: string; id: string; price: number }[];
  }[];
};
type Review = Data<"preview_order"> & { high_value_ack?: string };
const inviteCode = () =>
  location.hash.startsWith("#join=") ? location.hash.slice(6) : "";
export function Group({ profile }: { profile: Profile }) {
  const [invite, setInvite] = useState(inviteCode);
  const [id, select] = useState(invite ? "" : sessionStorage.party || "");
  const [party, update] = useState<Party>(),
    [review, show] = useState<Review>();
  const [name, rename] = useState(profile.name === "Guest" ? "" : profile.name),
    [budget, setBudget] = useState(profile.budget),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false),
    [filter, search] = useState(""),
    [copied, copy] = useState(false);
  const revision = useRef(0);
  const link = sessionStorage.invite
    ? location.origin + location.pathname + "#join=" + sessionStorage.invite
    : "";
  useEffect(() => {
    if (!id || party?.placed) return;
    let stopped = false;
    let timer: number;
    async function poll() {
      const stamp = revision.current;
      try {
        const data = await api<Party>("group", {
          action: "view",
          id,
          version: party?.version,
        });
        if (!stopped && stamp === revision.current && !data.unchanged) {
          update(data);
          show(undefined);
        }
      } catch (e) {
        if (!stopped) fail(readError(e));
      }
      if (!stopped) timer = window.setTimeout(poll, 1500);
    }
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [id, party?.placed, party?.version]);
  function reset() {
    revision.current++;
    sessionStorage.removeItem("party");
    sessionStorage.removeItem("invite");
    history.replaceState(null, "", location.pathname);
    select("");
    setInvite("");
    update(undefined);
    show(undefined);
    fail("");
    search("");
    copy(false);
  }
  async function run(action: string, extra: object = {}) {
    if (busy) return;
    setBusy(true);
    fail("");
    revision.current++;
    try {
      if (action === "create" || action === "join") {
        const data = await api<{ id: string; invite?: string }>(
          "group",
          invite ? { action, name, invite } : { action, name, budget },
        );
        sessionStorage.party = data.id;
        sessionStorage.invite = data.invite ?? "";
        history.replaceState(null, "", location.pathname);
        setInvite("");
        select(data.id);
      } else if (action === "review")
        show(
          await api<Review>("group", { action, id, version: party?.version }),
        );
      else if (action === "confirm" && review) {
        const result = await api<{ challenge?: string; placed?: boolean }>(
          "group",
          {
            action,
            id,
            proof: {
              confirmation_id: review.confirmation_id,
              high_value_ack: review.high_value_ack,
            },
          },
        );
        if (result.challenge)
          show({ ...review, high_value_ack: result.challenge });
        else if (result.placed) {
          update({ ...(party as Party), placed: true });
          show(undefined);
        }
      } else if (action === "edit") {
        update(
          await api<Party>("group", {
            action,
            id,
            version: party?.version,
            ...extra,
          }),
        );
        show(undefined);
      }
    } catch (e) {
      fail(readError(e));
      show(undefined);
    } finally {
      revision.current++;
      setBusy(false);
    }
  }
  const mine = party?.people?.find((p) => p.me);
  const items =
    party?.menus
      ?.flatMap((m) => m.dishes.map((d) => ({ ...d, kitchen: m.name })))
      .filter((d) =>
        (d.name + " " + d.kitchen).toLowerCase().includes(filter.toLowerCase()),
      ) ?? [];
  return (
    <section className="subpage party">
      <div className="eyebrow">Group ordering</div>
      <div className="between">
        <h2>
          {invite
            ? "Join the table"
            : party?.placed
              ? "Order placed"
              : "Order together"}
        </h2>
        {(id || invite) && (
          <button
            type="button"
            className="chip"
            disabled={busy}
            onClick={reset}
          >
            {party?.placed ? "New group" : "Close"}
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {!id ? (
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            run(invite ? "join" : "create");
          }}
        >
          <p>
            {invite
              ? "Check your diet and allergies in your profile before joining."
              : "Invite up to 11 friends for one delivery in " +
                profile.city +
                "."}{" "}
            Everyone shares one kitchen. All members’ restrictions apply to
            every dish.
          </p>
          <label>
            Your display name
            <input
              required
              maxLength={32}
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
          </label>
          {!invite && (
            <label>
              Group budget (₹)
              <input
                type="number"
                required
                min={1}
                max={profile.budget}
                value={budget || ""}
                onChange={(e) => setBudget(Number(e.target.value))}
              />
            </label>
          )}
          <button className="primary" type="submit" disabled={busy}>
            {invite ? "Join group" : "Create group"}
          </button>
        </form>
      ) : !party ? (
        <p>Loading group…</p>
      ) : party.placed ? (
        <p>Simulated group order confirmed. The host can track it in Orders.</p>
      ) : (
        <div className="tableGrid">
          <aside className="panel">
            <h3>
              {party.city} · ₹{party.total} / ₹{party.budget}
            </h3>
            {party.host && link && (
              <>
                <label>
                  Invitation link
                  <input
                    readOnly
                    value={link}
                    onFocus={(e) => e.target.select()}
                  />
                </label>
                <button
                  className="chip"
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(link);
                      copy(true);
                    } catch {
                      fail("Select and copy the link above.");
                    }
                  }}
                >
                  {copied ? "Copied" : "Copy link"}
                </button>{" "}
                <small>
                  Valid until {new Date(party.expires).toLocaleTimeString()}
                </small>
              </>
            )}
            {party.people.map((person) => (
              <div className="seat" key={person.name}>
                <strong>
                  {person.name}
                  {person.me ? " · You" : ""} · ₹{person.cost}
                </strong>
                {person.lines.map((l) => (
                  <div className="between" key={l.dish}>
                    <span>
                      {l.quantity} × {l.name} · ₹{l.cost}
                    </span>
                    {person.me && (
                      <button
                        className="chip"
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          run("edit", {
                            dish: l.dish,
                            quantity: l.quantity - 1,
                          })
                        }
                      >
                        − 1
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ))}
            {party.host ? (
              review ? (
                <div className="groupReview">
                  <h3>Review · ₹{review.total}</h3>
                  {review.items.map((i) => (
                    <p key={i.id}>
                      {i.quantity} × {i.name} · ₹{i.line_total}
                    </p>
                  ))}
                  <p>
                    {review.address} · {review.eta_minutes} min · Fees ₹0
                  </p>
                  <small>
                    {review.diet} · Excludes{" "}
                    {review.allergens.join(", ") || "none"} · Simulated
                  </small>
                  <button
                    type="button"
                    className="primary"
                    disabled={busy}
                    onClick={() => run("confirm")}
                  >
                    {review.high_value_ack
                      ? "Confirm again"
                      : "Place group order"}{" "}
                    · ₹{review.total}
                  </button>
                  <button
                    type="button"
                    className="chip"
                    onClick={() => show(undefined)}
                  >
                    Back
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="primary"
                  disabled={busy || !party.total}
                  onClick={() => run("review")}
                >
                  Review group order
                </button>
              )
            ) : (
              <small>Only the host can check out.</small>
            )}
          </aside>
          <div>
            <label>
              Shared menu
              <input
                type="search"
                placeholder="Search dishes or kitchens"
                value={filter}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <small>
              First pick sets the kitchen. Everyone’s filters apply.
            </small>
            {!items.length && <p>No compatible matches.</p>}
            {items.map((d) => (
              <div className="seat between" key={d.id}>
                <span>
                  {d.name}
                  <br />
                  <small>
                    {d.kitchen} · ₹{d.price}
                  </small>
                </span>
                <button
                  type="button"
                  className="chip"
                  disabled={busy || party.total + d.price > party.budget}
                  onClick={() =>
                    run("edit", {
                      dish: d.id,
                      quantity:
                        1 +
                        (mine?.lines.find((l) => l.dish === d.id)?.quantity ??
                          0),
                    })
                  }
                >
                  + Add
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

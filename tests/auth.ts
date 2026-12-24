import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { connect } from "../src/db.ts";
import { createApp } from "../src/app.ts";
import { seed } from "../src/data.ts";
const db = await connect("", "memory://");
const server = createApp(db).listen(0, "127.0.0.1");
let root = "";
before(async () => {
  if (!server.listening) await once(server, "listening");
  const addr = server.address();
  if (!addr || typeof addr === "string") throw Error();
  root = `http://127.0.0.1:${addr.port}/api/`;
  await seed(db);
});
after(async () => {
  server.close();
  await db.close();
});
async function call(
  path: string,
  status: number,
  body?: unknown,
  token?: string,
  method = body ? "POST" : "GET",
) {
  const res = await fetch(root + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token ?? ""}`,
    },
    body: JSON.stringify(body),
  });
  assert.equal(res.status, status, path);
  assert.equal(res.headers.get("cache-control"), "no-store");
  return status === 204 ? null : res.json();
}
const base = {
  diet: "veg",
  city: "Bengaluru",
  budget: 500,
  allergens: ["peanuts", "milk"],
};
const profile = {
  ...base,
  name: "Test",
  address: "Synthetic address",
  lat: 13,
  lng: 77,
};
const issue = async (data = base) =>
  (await call("eval/token", 200, data)).token;
const read = (token: string, status = 200) =>
  call("profile", status, undefined, token);
test("seed twice and retain original ids and spice values", async () => {
  await seed(db);
  assert.equal(
    (
      await db.query(
        "select count(*)::int as n from dishes where spice_level=0",
      )
    )[0].n,
    430,
  );
  assert.equal(
    (await db.query("select restaurant_id from dishes where id='D0001'"))[0]
      .restaurant_id,
    "R001",
  );
});
test("four official diets and deterministic location", async () => {
  for (const diet of ["jain", "veg", "nonveg", "eggetarian"]) {
    const { profile: p } = await read(await issue({ ...base, diet }));
    assert.equal(p.diet, diet);
    assert.deepEqual(p.allergens, ["peanut", "dairy"]);
    assert.equal(p.estimated, true);
    assert.equal(p.lat, 12.9716);
  }
});
test("reject unsupported constraints and extra fields", async () => {
  for (const data of [
    { city: "Paris" },
    { diet: "egg" },
    { allergens: ["unknown"] },
    { budget: -1 },
    { budget: 2.2 },
    { owner: randomUUID() },
  ])
    await call("eval/token", 400, { ...base, ...data });
});
test("identical evaluation profiles are isolated", async () => {
  const [a, b] = await Promise.all([issue(), issue()]);
  assert.notEqual((await read(a)).id, (await read(b)).id);
  await call("profile", 400, { ...profile, id: (await read(b)).id }, a, "PUT");
  await call("profile", 200, { ...profile, budget: 250 }, a, "PUT");
  assert.equal((await read(a)).version, 2);
  assert.equal((await read(b)).profile.budget, 500);
});
test("login, duplicate signup, persisted edit and session revocation", async () => {
  const credentials = { email: "test@example.invalid", password: randomUUID() };
  const { token } = await call("auth/signup", 201, { ...credentials, profile });
  await call("auth/signup", 409, { ...credentials, profile });
  await call("auth/login", 401, { ...credentials, password: randomUUID() });
  await call("profile", 200, { ...profile, name: "Updated" }, token, "PUT");
  await call("auth/logout", 204, {}, token);
  await read(token, 401);
  const session = await call("auth/login", 200, credentials);
  const user = await read(session.token);
  assert.equal(user.profile.name, "Updated");
  assert.equal(user.password_hash, undefined);
  assert.equal(
    (await db.query("select digest from sessions where owner=$1", [user.id]))[0]
      .digest.length,
    64,
  );
});
test("missing, invalid and expired credentials", async () => {
  await read("", 401);
  await read("x".repeat(43), 401);
  const token = await issue();
  await db.query(
    "update sessions set expires=now()-interval '1 second' where owner=$1",
    [(await read(token)).id],
  );
  await read(token, 401);
});
test("oversize and evaluation quota", async () => {
  await call("eval/token", 413, { body: "x".repeat(13000) });
  for (let i = 0; i < 180; i++) {
    const res = await fetch(`${root}eval/token`, { method: "POST" });
    if (res.status === 429) return;
    assert.equal(res.status, 400);
  }
  assert.fail("missing rate limit");
});
test("web and MCP quotas are independent and both require normal authorization", async () => {
  await fetch(root + "profile");
  const web = await fetch(root + "profile");
  const mcp = await fetch(root.replace("/api/", "/mcp"), { method: "POST" });
  assert.equal(web.status, 401);
  assert.equal(mcp.status, 401);
  assert.equal(mcp.headers.get("ratelimit-remaining"), "599");
  assert.notEqual(web.headers.get("ratelimit-remaining"), "599");
});
test("startup reuses a matching complete catalogue and repairs missing rows", async () => {
  assert.equal(await seed(db, true), false);
  await db.query("delete from dishes where id='D3000'");
  assert.equal(await seed(db, true), true);
  assert.equal(await seed(db, true), false);
  await db.query("update catalogue_seed set version='old'");
  assert.equal(await seed(db, true), true);
});
test("only the static storefront gets API preflight permission, never MCP", async () => {
  const storefront = "https://twiggy-genie-amal09.onrender.com";
  for (const [path, origin, allowed] of [
    ["/api/genie", storefront, true],
    ["/api/genie", "https://unrelated.example", false],
    ["/mcp", storefront, false],
  ] as const) {
    const r = await fetch(new URL(path, root), {
      method: "OPTIONS",
      headers: { Origin: origin, "Access-Control-Request-Method": "POST" },
    });
    assert.equal(
      r.headers.get("access-control-allow-origin"),
      allowed ? storefront : null,
    );
    if (allowed) assert.equal(r.status, 204);
  }
});
test("burst sign-ins serialize password checks and issue independent sessions", async () => {
  const credentials = {
    email: "burst@example.invalid",
    password: randomUUID(),
  };
  await call("auth/signup", 201, { ...credentials, profile });
  const sessions = await Promise.all(
    Array.from({ length: 3 }, () => call("auth/login", 200, credentials)),
  );
  assert.equal(new Set(sessions.map((s) => s.token)).size, 3);
  const users = await Promise.all(sessions.map((s) => read(s.token)));
  assert.equal(new Set(users.map((u) => u.id)).size, 1);
});

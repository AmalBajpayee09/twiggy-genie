import { target } from "./target.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { connect } from "../dist/src/db.js";
import { createApp } from "../dist/src/app.js";
import { seed } from "../dist/src/data.js";
process.env.ORDER_STEP_MS = "30000";
if (process.env.TEST_MODEL !== "1") process.env.GENIE_MODEL = "off";
const remote = process.env.APP_URL ? target(process.env.APP_URL) : null;
const db = remote ? null : await connect("", "memory://");
if (db) await seed(db);
const server = db ? createApp(db).listen(0, "127.0.0.1") : null;
if (server) await once(server, "listening");
const site = remote ?? `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || undefined,
  args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
const failures = [];
try {
  // Model a cold host returning a landing page, then HTTP 502. Only
  // readiness may retry, and the user's draft must survive startup.
  const cold = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  try {
    let health = 0,
      tokens = 0;
    await cold.route("**/health", async (route) => {
      health++;
      if (health < 3)
        return route.fulfill({
          status: health === 1 ? 200 : 502,
          contentType: "text/html",
          body: "Waking up",
          headers: { "access-control-allow-origin": new URL(site).origin },
        });
      if (health === 3)
        await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    cold.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith("/api/eval/token"))
        tokens++;
    });
    await cold.goto(site, { waitUntil: "domcontentloaded", timeout: 90000 });
    const draft = cold.getByLabel("Message Genie");
    await draft.fill("A spicy dosa");
    await cold.getByText(/Waking the kitchen/).waitFor();
    await cold
      .locator(".prompts button:enabled")
      .first()
      .waitFor({ timeout: 105000 });
    assert.equal(await draft.inputValue(), "A spicy dosa");
    assert.ok(health >= 3);
    assert.equal(tokens, 1);
    console.log("Cold readiness recovered without replay or draft loss");
  } finally {
    await cold.close();
  }
  for (const [width, height, action] of [
    [390, 844, "tap"],
    [1366, 850, "click"],
    [390, 844, "escape"],
  ]) {
    const intro = await browser.newPage({
      viewport: { width, height },
      hasTouch: action === "tap",
      reducedMotion: "no-preference",
    });
    try {
      // Freeze auto-dismissal during manual checks. A broken handler must fail
      // even if Playwright takes longer than the intro to dispatch the input.
      const start = new Date("2026-01-01T00:00:00Z");
      await intro.clock.install({ time: start });
      await intro.clock.pauseAt(new Date(start.getTime() + 60000));
      await intro.goto(site, { waitUntil: "domcontentloaded", timeout: 90000 });
      const skip = intro.getByRole("button", { name: "Skip intro" });
      await skip.waitFor();
      await intro.locator(".overture").evaluate((el) => {
        for (const animation of el.getAnimations({ subtree: true }))
          animation.pause();
      });
      assert.equal(
        await intro.locator(".art canvas").getAttribute("width"),
        null,
      );
      if (action === "tap") await skip.tap();
      else if (action === "click") await skip.click();
      else await intro.keyboard.press("Escape");
      await intro
        .locator(".overture")
        .waitFor({ state: "detached", timeout: 5000 });
      console.log("Opening dismissed", width, action);
    } finally {
      await intro.close();
    }
  }
  for (const [width, height] of [
    [1366, 850],
    [390, 844],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: width < 500 ? "reduce" : "no-preference",
    });
    page.setDefaultTimeout(remote ? 90000 : 30000);
    page.on("pageerror", (e) => failures.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" && !m.text().includes("favicon"))
        failures.push(m.text().slice(0, 170));
    });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const click = async (name) => {
      console.log("Checking", name);
      await button(name).click();
    };
    const shot = async (name) => {
      if (process.env.SHOTS)
        await page.screenshot({ path: `../${name}${width}.jpg`, quality: 83 });
    };
    const send = async (text) => {
      await page.getByLabel("Message Genie").fill(text);
      await click("Send message");
    };
    try {
      await page.addInitScript(() => {
        // Exercise our UI boundary without recording audio or requiring cloud speech.
        window.SpeechRecognition = class {
          start() {
            this.onstart();
            this.onresult({ results: [[{ transcript: "एक डोसा" }]] });
            this.onend();
          }
          abort() {}
        };
        Object.defineProperty(window, "speechSynthesis", {
          value: {
            cancel() {},
            speak(u) {
              document.body.dataset.said = u.text;
            },
          },
        });
        window.SpeechSynthesisUtterance = class {
          constructor(text) {
            this.text = text;
          }
        };
      });
      await page.goto(site, { waitUntil: "domcontentloaded" });
      if (width > 500) {
        await page
          .getByRole("dialog", { name: "Welcome to Twiggy Genie" })
          .waitFor();
        await page
          .locator(".overture")
          .waitFor({ state: "detached", timeout: 6500 });
      } else {
        await page.locator(".hero").waitFor();
        assert.equal(await page.locator(".overture").count(), 0);
      }
      await page.locator(".prompts button:enabled").first().waitFor();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth + 1,
        ),
      );
      if (width > 500) {
        await page.waitForFunction(
          () => document.querySelector(".art canvas")?.width > 300,
        );
        await click("Pause animation");
        await click("Play animation");
      }
      await click("Voice controls");
      await page.getByLabel("Speech language").selectOption("hi-IN");
      await click("Record");
      assert.equal(
        await page.getByLabel("Message Genie").inputValue(),
        "एक डोसा",
      );
      assert.equal(await page.locator(".receipt").count(), 0);
      await click("Read replies");
      await click("Voice controls");
      await send("डोसा सुझाओ");
      await page.locator("body[data-said] .cards").first().waitFor();
      await page.reload();
      await page.locator(".prompts button:enabled").first().waitFor();
      assert.equal(await page.locator(".overture").count(), 0);
      await click("Sign in");
      await click("New here? Create an account");
      const email = `${randomUUID()}@example.invalid`,
        password = randomUUID();
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      await page.getByLabel("Name", { exact: true }).fill("Asha");
      await page.getByLabel("Budget (₹)").fill("1200");
      await click("peanut");
      await click("Create account");
      await page
        .locator(".signin span")
        .filter({ hasText: "Asha" })
        .waitFor({ state: "attached" });
      await page.locator(".prompts button:enabled").first().waitFor();
      assert.equal(await page.locator(".overture").count(), 0);
      await click("Bengaluru");
      assert.equal(await button("peanut").getAttribute("aria-pressed"), "true");
      await click("Sign out");
      await page
        .locator(".signin span")
        .filter({ hasText: "Sign in" })
        .waitFor({ state: "attached" });
      await page.locator(".prompts button:enabled").first().waitFor();
      assert.equal(await page.locator(".overture").count(), 0);
      await click("Sign in");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      await page
        .locator("form")
        .getByRole("button", { name: "Sign in", exact: true })
        .click();
      await page
        .locator(".signin span")
        .filter({ hasText: "Asha" })
        .waitFor({ state: "attached" });
      await page.locator(".prompts button:enabled").first().waitFor();
      assert.equal(await page.locator(".overture").count(), 0);
      await click("Discover");
      await page.getByLabel("Search food").fill("Dosa");
      const cover = page.locator(".restaurant .food").first();
      await cover.waitFor();
      assert.match(
        await cover.evaluate((el) => getComputedStyle(el).backgroundImage),
        /\/menu\/(south|specials)\.webp/,
      );
      await page.locator(".restaurant").first().click();
      await page
        .locator(".dish .food")
        .first()
        .evaluate(async (el) => {
          const image = new Image();
          image.src = getComputedStyle(el).backgroundImage.slice(5, -2);
          await image.decode();
        });
      if (process.env.SHOTS) {
        await page.locator(".grid").evaluate(async (el) => {
          await Promise.all(
            el
              .getAnimations({ subtree: true })
              .filter((a) => a.effect?.getTiming().iterations === 1)
              .map((a) => a.finished),
          );
        });
        await shot("dishes");
      }
      await page.locator(".dish .add").first().click();
      await page.locator(".receipt").waitFor();
      await click("Not now");
      await click("Open cart");
      await page.locator(".modal [aria-label^=Increase]").first().click();
      await page.locator(".receipt").waitFor();
      assert.match(await page.locator(".receipt").innerText(), /2 ×/);
      await click("Open cart");
      await page.locator(".modal").getByText("Clear cart").click();
      await page.getByText("Cart cleared.", { exact: false }).waitFor();
      await send("suggest a spicy dosa for dinner");
      await page.locator(".cards .add:enabled").first().waitFor();
      await shot("chat");
      await page.locator(".cards .add").first().click();
      await page.locator(".receipt").waitFor();
      await shot("preview");
      if (db) {
        assert.equal(
          (
            await db.query(
              "select id from orders where owner=(select id from accounts where email=$1)",
              [email],
            )
          ).length,
          0,
        );
      } else {
        const count = await page.evaluate(
          async (origin) => {
            const response = await fetch(new URL("/api/genie", origin), {
              headers: {
                Authorization: "Bearer " + sessionStorage.getItem("token"),
              },
            });
            if (!response.ok) throw Error("history unavailable");
            return (await response.json()).orders.length;
          },
          process.env.API_ORIGIN ? target(process.env.API_ORIGIN) : site,
        );
        assert.equal(count, 0);
      }
      await page.locator(".receipt .primary").click();
      await page.locator(".tracking").waitFor();
      await page.waitForFunction(
        () => document.querySelector(".city")?.width > 300,
      );
      await shot("track");
      await page.reload();
      await page.locator(".prompts button:enabled").first().waitFor();
      await click("Orders");
      await page.locator(".tracking").waitFor();
      await click("Cancel order");
      await page
        .locator(".tracking .eyebrow")
        .filter({ hasText: "CANCELLED" })
        .waitFor();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth + 1,
        ),
      );
      await click("Group");
      await page.getByLabel("Your display name").fill("Host");
      await click("Create group");
      const link = await page.getByLabel("Invitation link").inputValue();
      const friend = await browser.newPage({ viewport: { width, height } });
      try {
        await friend.goto(link);
        await friend.getByLabel("Your display name").fill("Friend");
        await friend.getByRole("button", { name: "Join group" }).click();
        await friend.getByRole("button", { name: "+ Add" }).first().click();
        await page
          .locator(".seat")
          .filter({ hasText: "Friend" })
          .filter({ hasText: "1 ×" })
          .waitFor();
        assert.equal(await friend.getByText("Review group order").count(), 0);
        await click("Review group order");
        await page.locator(".groupReview").waitFor();
        await shot("group");
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth + 1,
          ),
        );
        await page.getByRole("button", { name: /Place group order/ }).click();
        await friend.getByText("Order placed", { exact: true }).waitFor();
      } finally {
        await friend.close();
      }
      console.log("Browser journey passed", width, height);
    } catch (e) {
      console.error("Browser check failed at viewport", width, height);
      await shot("failed");
      throw e;
    } finally {
      await page.close();
    }
  }
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
  server?.close();
  await db?.close();
}

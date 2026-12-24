import { z } from "zod";
import type { Dish } from "./contracts.ts";
import { centres } from "./cities.ts";
const cache = new Map<string, { until: number; weather: Promise<string> }>();
async function current(city: string) {
  try {
    const [lat, lng] = centres[city as keyof typeof centres];
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,precipitation`,
      { signal: AbortSignal.timeout(12000), redirect: "error" },
    );
    if (!res.ok) {
      console.warn("Weather HTTP", res.status);
      return "";
    }
    const data = z
      .object({ temperature_2m: z.number(), precipitation: z.number() })
      .parse((await res.json()).current);
    return data.precipitation > 0
      ? "rain"
      : data.temperature_2m >= 30
        ? "heat"
        : data.temperature_2m.toFixed(1) + "°C";
  } catch (e) {
    if (process.env.RENDER === "true")
      console.warn(
        "Weather unavailable",
        e instanceof Error ? e.name : "error",
      );
    return "";
  }
}
// A slow first read should not delay chat or poison the full cache window.
export function warmWeather(city: string) {
  if (process.env.WEATHER === "off" || !Object.hasOwn(centres, city))
    return Promise.resolve("");
  const hit = cache.get(city);
  if (hit && hit.until > Date.now()) return hit.weather;
  const entry = { until: Date.now() + 600000, weather: current(city) };
  cache.set(city, entry);
  void entry.weather.then((value) => {
    if (!value) entry.until = Date.now() + 60000;
  });
  return entry.weather;
}
export async function weather(city: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      warmWeather(city),
      new Promise<string>((resolve) => {
        timer = setTimeout(() => resolve(""), 1500);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
export function context(s: string, condition: string, now = Date.now()) {
  const hour = new Date(now + 19800000).getUTCHours();
  const meal =
    s.match(/breakfast|lunch|dinner|late night|snack/)?.[0] ??
    (hour < 5 || hour >= 23
      ? "late night"
      : hour < 11
        ? "breakfast"
        : hour < 16
          ? "lunch"
          : hour < 19
            ? "snack"
            : "dinner");
  const patterns = {
    breakfast: /idli|dosa|upma|poha|paratha/,
    lunch: /thali|bowl|rice|dal/,
    dinner: /curry|dal|biryani|khichdi/,
    snack: /chaat|roll|fruit|puri/,
    "late night": /khichdi|idli|salad|bowl/,
  };
  const match = patterns[meal as keyof typeof patterns];
  return {
    label:
      meal +
      (condition ? " · " + condition + " in your city (Open-Meteo)" : ""),
    boost(d: Dish) {
      const name = d.name.toLowerCase();
      const seasonal =
        condition === "rain"
          ? /curry|dal|sambar|khichdi|bhaji/.test(name)
          : condition === "heat" && /fruit|salad|sprouts|curd/.test(name);
      return (
        (seasonal ? 1 : 0) +
        (match.test(name) ? 0.6 : 0) +
        (meal === "lunch" || meal === "late night"
          ? Math.max(0, 50 - d.eta_minutes) / 80
          : 0)
      );
    },
  };
}

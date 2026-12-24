import { z } from "zod";
export function appOrigin() {
  const url = process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL;
  return url ? new URL(url).origin : undefined;
}
export function proxyHops() {
  return z.coerce
    .number()
    .int()
    .min(0)
    .max(5)
    .parse(process.env.TRUST_PROXY_HOPS ?? 0);
}
export function checkDatabase(url: string) {
  const parsed = new URL(url);
  if (!["postgres:", "postgresql:"].includes(parsed.protocol))
    throw Error("Expected a PostgreSQL URL");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if (
    !local &&
    (parsed.searchParams.get("sslmode") !== "verify-full" ||
      parsed.searchParams.has("host") ||
      parsed.searchParams.has("ssl"))
  )
    throw Error("Use a direct PostgreSQL URL with sslmode=verify-full");
}

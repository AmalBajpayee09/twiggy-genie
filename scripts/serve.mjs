import { existsSync } from "node:fs";
if (!process.env.DATABASE_URL) throw Error("Set DATABASE_URL before serving");

process.env.NODE_ENV = "production";
if (existsSync("dist/catalogue.zip"))
  process.env.DATASET_ZIP = "dist/catalogue.zip";
await import("../dist/src/seed.js");
if (["groq", "smol"].includes(process.env.GENIE_MODEL)) {
  const { enabled, start } = await import("./backup.mjs");
  if (enabled) {
    await start();
    process.env.SMOL_ENABLED = "1";
  }
}
await import("../dist/src/server.js");

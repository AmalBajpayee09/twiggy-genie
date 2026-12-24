import { existsSync } from "node:fs";
if (!process.env.DATABASE_URL) throw Error("Set DATABASE_URL before serving");

process.env.NODE_ENV = "production";
if (existsSync("dist/catalogue.zip"))
  process.env.DATASET_ZIP = "dist/catalogue.zip";
let warming;
if (["groq", "smol"].includes(process.env.GENIE_MODEL)) {
  const { enabled, start } = await import("./backup.mjs");
  if (enabled) {
    warming = start();
    process.env.SMOL_ENABLED = "1";
  }
}
const { serve } = await import("../dist/src/server.js");
await serve(warming);

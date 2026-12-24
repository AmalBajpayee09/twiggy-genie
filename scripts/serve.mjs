import { existsSync } from "node:fs";
if (!process.env.DATABASE_URL) throw Error("Set DATABASE_URL before serving");
if (process.env.GENIE_MODEL === "groq" && !process.env.GROQ_API_KEY)
  throw Error("Set GROQ_API_KEY before serving");
process.env.NODE_ENV = "production";
if (existsSync("dist/catalogue.zip"))
  process.env.DATASET_ZIP = "dist/catalogue.zip";
await import("../dist/src/seed.js");
await import("../dist/src/server.js");

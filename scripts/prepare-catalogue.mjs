import { writeFile } from "node:fs/promises";
import { archive } from "../dist/src/data.js";
await writeFile("dist/catalogue.zip", await archive());
if (["groq", "smol"].includes(process.env.GENIE_MODEL)) {
  const { enabled, prepare } = await import("./backup.mjs");
  if (enabled) await prepare();
}

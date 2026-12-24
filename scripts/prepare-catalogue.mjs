import { writeFile } from "node:fs/promises";
import { archive } from "../dist/src/data.js";
await writeFile("dist/catalogue.zip", await archive());

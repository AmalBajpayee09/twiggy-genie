import { build } from "esbuild";
import { cpSync, rmSync } from "node:fs";
const cdn = process.argv.includes("--cdn");
const outdir = cdn ? "dist/site" : "dist/web";
rmSync(outdir, { recursive: true, force: true });
await build({
  entryPoints: ["web/main.tsx"],
  bundle: true,
  external: ["/food.webp"],
  format: "esm",
  jsx: "automatic",
  target: "es2022",
  splitting: true,
  minify: true,
  outdir,
  loader: { ".woff2": "file" },
  legalComments: "external",
  define: {
    TWIGGY_API: JSON.stringify(
      cdn ? "https://twiggy-genie-fggx.onrender.com" : "",
    ),
    "process.env.NODE_ENV": '"production"',
  },
});
if (cdn) cpSync("public", outdir, { recursive: true });

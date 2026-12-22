import { build } from "esbuild";
import { rmSync } from "node:fs";
rmSync("dist/web", { recursive: true, force: true });
await build({
  entryPoints: ["web/main.tsx"],
  bundle: true,
  external: ["/food.webp"],
  format: "esm",
  jsx: "automatic",
  target: "es2022",
  splitting: true,
  minify: true,
  outdir: "dist/web",
  loader: { ".woff2": "file" },
  legalComments: "external",
  define: { "process.env.NODE_ENV": '"production"' },
});

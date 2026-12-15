import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { copyFile } from "node:fs/promises";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

await build({
  absWorkingDir: projectRoot,
  entryPoints: { renderer: "src/renderer/index.tsx", styles: "src/renderer/styles.css" },
  outdir: path.join(projectRoot, "dist", "renderer"),
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome130",
  define: { "process.env.NODE_ENV": '"production"' },
  minify: true,
  sourcemap: true,
  logLevel: "info"
});

await copyFile(
  path.join(projectRoot, "src", "renderer", "index.html"),
  path.join(projectRoot, "dist", "renderer", "index.html")
);

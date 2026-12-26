import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(pkgRoot, "package.json"), "utf8"));
const distDir = path.join(pkgRoot, "dist");

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

const externals = [
  ...Object.keys(pkg.dependencies || {}),
  ...Object.keys(pkg.peerDependencies || {}),
  "elkjs/*",
];

await build({
  entryPoints: [path.join(pkgRoot, "src/index.ts")],
  outfile: path.join(distDir, "index.js"),
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  sourcemap: true,
  external: externals,
});

const tscBin = process.platform === "win32" ? "npx.cmd" : "npx";
execFileSync(tscBin, ["tsc", "-p", path.join(pkgRoot, "tsconfig.build.json")], {
  cwd: pkgRoot,
  stdio: "inherit",
  shell: process.platform === "win32",
});

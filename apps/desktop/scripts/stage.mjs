// Builds everything the desktop app needs into apps/desktop/stage/api-runtime:
//   dist/server/api.mjs   the API + static server, bundled (workspace TypeScript only; npm packages stay external)
//   drizzle/              the database migrations (db/index.ts finds them at ../../drizzle from the bundle)
//   web/                  the Vite build of apps/web
//   node_modules/         the npm packages the bundle imports, installed with plain npm
//
// Flags: --skip-web (reuse apps/web/dist)   --no-install (skip npm install; for offline testing)
import { build } from "esbuild";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const flags = new Set(process.argv.slice(2));
const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(desktopDir, "..", "..");
const runtime = path.join(desktopDir, "stage", "api-runtime");
const step = (msg) => console.log(`\n== ${msg}`);

function run(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const needsShell = process.platform === "win32" && /\.(cmd|bat)$/i.test(command);
    const child = spawn(command, args, { cwd, stdio: "inherit", shell: needsShell });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${command} ${args.join(" ")} exited with ${code}`))));
  });
}

/** Runs pnpm the way the repo does: through the pnpm that started this script, else corepack. */
function pnpm(args) {
  const exec = process.env.npm_execpath;
  if (exec && /pnpm/i.test(path.basename(exec))) {
    return /\.(c|m)?js$/i.test(exec) ? run(process.execPath, [exec, ...args], repoRoot) : run(exec, args, repoRoot);
  }
  return run(process.platform === "win32" ? "corepack.cmd" : "corepack", ["pnpm", ...args], repoRoot);
}

const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));

// ---------------------------------------------------------------- 1. web build
if (flags.has("--skip-web")) {
  step("web build skipped (--skip-web)");
} else {
  step("building the web app");
  await pnpm(["--filter", "@phrenia/web", "build"]);
}
const webDist = path.join(repoRoot, "apps", "web", "dist");
if (!existsSync(path.join(webDist, "index.html"))) {
  throw new Error(`No web build found at ${webDist}. Run without --skip-web, or run: corepack pnpm --filter @phrenia/web build`);
}

// ---------------------------------------------------------------- 2. clean
step("cleaning stage/api-runtime");
await rm(runtime, { recursive: true, force: true });
await mkdir(path.join(runtime, "dist", "server"), { recursive: true });

// ---------------------------------------------------------------- 3. which npm packages stay external
const owners = ["apps/api", "packages/shared", "packages/planning-engine", "packages/ai-core"].map((p) => path.join(repoRoot, p));
const declared = new Map(); // name -> declared range
for (const dir of owners) {
  const pkg = await readJson(path.join(dir, "package.json"));
  for (const [name, range] of Object.entries(pkg.dependencies ?? {})) {
    if (name.startsWith("@phrenia/") || String(range).startsWith("workspace:")) continue; // these are bundled
    if (!declared.has(name)) declared.set(name, range);
  }
}
const externals = [...declared.keys()].sort();
console.log("external packages:", externals.join(", "));

// ---------------------------------------------------------------- 4. bundle the API + static server
step("bundling the API");
await build({
  entryPoints: [path.join(desktopDir, "src", "api-main.mjs")],
  outfile: path.join(runtime, "dist", "server", "api.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  external: externals,
  legalComments: "none",
  logLevel: "info",
});

// ---------------------------------------------------------------- 5. migrations and web files
step("copying migrations and the web build");
await cp(path.join(repoRoot, "apps", "api", "drizzle"), path.join(runtime, "drizzle"), { recursive: true });
await cp(webDist, path.join(runtime, "web"), { recursive: true });

// ---------------------------------------------------------------- 6. runtime node_modules, with the versions you have installed
step("preparing the runtime package list");
async function installedVersion(name) {
  const places = [...owners.map((d) => path.join(d, "node_modules", name)), path.join(repoRoot, "node_modules", name)];
  for (const place of places) {
    try { return (await readJson(path.join(place, "package.json"))).version; } catch { /* try the next place */ }
  }
  return undefined;
}
const dependencies = {};
for (const name of externals) dependencies[name] = (await installedVersion(name)) ?? declared.get(name);
await writeFile(
  path.join(runtime, "package.json"),
  JSON.stringify({ name: "phrenia-api-runtime", private: true, type: "module", dependencies }, null, 2) + "\n",
);
console.log(dependencies);

if (flags.has("--no-install")) {
  step("npm install skipped (--no-install)");
} else {
  step("installing runtime packages with npm");
  await run(process.platform === "win32" ? "npm.cmd" : "npm", ["install", "--omit=dev", "--no-audit", "--no-fund", "--loglevel=error"], runtime);
}

// ---------------------------------------------------------------- 7. sanity checks
step("checking the result");
const must = ["dist/server/api.mjs", "drizzle/meta/_journal.json", "web/index.html"];
if (!flags.has("--no-install")) must.push("node_modules/@electric-sql/pglite/package.json", "node_modules/better-auth/package.json");
for (const rel of must) {
  if (!existsSync(path.join(runtime, rel))) throw new Error(`Missing in the runtime: ${rel}`);
}
const size = (await stat(path.join(runtime, "dist", "server", "api.mjs"))).size;
console.log(`ok: api.mjs ${(size / 1024).toFixed(0)} KB, runtime in ${runtime}`);

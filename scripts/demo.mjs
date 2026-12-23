#!/usr/bin/env node
// Exhibition / offline demo entrypoint: production Next server + optional local API.
// Works without internet (all imagery, model outputs and fonts are bundled).
import { existsSync } from "node:fs";
import path from "node:path";
import { isWin, killTree, root, run } from "./lib.mjs";

const webDir = path.join(root, "apps", "web");
const port = process.env.SOUNTKYI_WEB_PORT || "3100";
const apiPort = process.env.SOUNTKYI_API_PORT || "8787";
const apiUrl = process.env.SOUNTKYI_API_URL || `http://127.0.0.1:${apiPort}`;
process.env.SOUNTKYI_API_URL = apiUrl;
const py = isWin ? path.join(root, "services", "api", ".venv", "Scripts", "python.exe") : path.join(root, "services", "api", ".venv", "bin", "python");

if (!existsSync(path.join(root, "apps", "web", ".next", "BUILD_ID"))) {
  console.error("[sountkyi] No production build found. Run `pnpm build` once, then `pnpm demo`.");
  process.exit(1);
}

const hasApi = existsSync(py);
console.log(`[sountkyi] demo mode — web: http://localhost:${port} · API: ${hasApi ? `${apiUrl} (local EarthNet inference)` : "not installed (Cached mode only)"}`);
console.log("[sountkyi] offline-ready: cached satellite imagery + real precomputed analysis are bundled; the app runs without internet.");

const web = run(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", port], { cwd: webDir });
let api = null;
if (hasApi) {
  api = run(process.execPath, [path.join(root, "scripts", "api.mjs")]);
}

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  killTree(web);
  killTree(api);
  setTimeout(() => process.exit(code), 300);
}
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => stop(0));
web.on("exit", (code) => stop(code ?? 0));
api?.on("exit", (code) => {
  if (!stopping) console.log(`[sountkyi] API exited (${code}); web keeps running in Cached mode.`);
});

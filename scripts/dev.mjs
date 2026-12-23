#!/usr/bin/env node
// Development: web (Next dev on :3100) + API (uvicorn on :8787) together.
// The web app works even if the API is unavailable (Cached mode).
import { existsSync } from "node:fs";
import path from "node:path";
import { isWin, killTree, resolvePnpm, root, run } from "./lib.mjs";

const pnpm = resolvePnpm();
const py = isWin ? path.join(root, "services", "api", ".venv", "Scripts", "python.exe") : path.join(root, "services", "api", ".venv", "bin", "python");

console.log("[sountkyi] starting web (http://localhost:3100) and API (http://127.0.0.1:8787)…");
const web = run(pnpm, ["--filter", "@sountkyi/web", "dev"]);
let api = null;
if (existsSync(py)) {
  api = run(process.execPath, [path.join(root, "scripts", "api.mjs")]);
} else {
  console.log("[sountkyi] API venv not found — running web only in Cached mode (see README to set up the API).");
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

#!/usr/bin/env node
// Starts the SountKyi local model service (FastAPI / uvicorn) with the project venv.
// Usage: node scripts/api.mjs   (or: pnpm api)
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const isWin = process.platform === "win32";
const venv = path.join(root, "services", "api", ".venv");
const py = isWin ? path.join(venv, "Scripts", "python.exe") : path.join(venv, "bin", "python");
const port = process.env.SOUNTKYI_API_PORT || "8787";

if (!existsSync(py)) {
  console.error(`\n[sountkyi] Python venv not found at services/api/.venv\nCreate it once with:\n  python3 -m venv services/api/.venv\n  services/api/.venv/bin/pip install -r services/api/requirements.txt\n(The web app still works without the API in Cached mode.)\n`);
  process.exit(1);
}

const args = ["-m", "uvicorn", "app.main:app", "--app-dir", path.join("services", "api"), "--host", "127.0.0.1", "--port", port];
const child = spawn(py, args, { cwd: root, stdio: "inherit", env: { ...process.env, PYTHONUNBUFFERED: "1" } });
child.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    if (!child.killed) child.kill(sig);
  });
}

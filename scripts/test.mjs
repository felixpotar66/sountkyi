#!/usr/bin/env node
// Runs web unit tests (node:test) and, when the Python venv exists, API/ML tests (pytest).
import { existsSync } from "node:fs";
import path from "node:path";
import { isWin, root, run } from "./lib.mjs";

function runToCompletion(cmd, args, cwd) {
  return new Promise((resolve) => {
    const child = run(cmd, args, { cwd });
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

let failed = false;

console.log("\n[sountkyi] web unit tests (node:test)");
const webCode = await runToCompletion(process.execPath, ["--test", "--test-reporter=spec", "tests/geo.test.mjs", "tests/nationwide.test.mjs"], path.join(root, "apps", "web"));
if (webCode !== 0) failed = true;

const py = isWin ? path.join(root, "services", "api", ".venv", "Scripts", "python.exe") : path.join(root, "services", "api", ".venv", "bin", "python");
if (existsSync(py)) {
  console.log("\n[sountkyi] API + ML tests (pytest)");
  const code = await runToCompletion(py, ["-m", "pytest", "services/api/tests", "-q"], root);
  if (code !== 0) failed = true;
} else {
  console.log("\n[sountkyi] Python venv not found — skipping API/ML tests (pip install -r services/api/requirements.txt).");
}

process.exit(failed ? 1 : 0);

#!/usr/bin/env node
// Shared helpers for the Node launcher scripts (macOS / Linux / Windows).
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(__dirname, "..");
export const isWin = process.platform === "win32";

/** Resolve the pnpm binary: explicit env → sibling of the running node binary → PATH. */
export function resolvePnpm() {
  if (process.env.PNPM_BIN) return process.env.PNPM_BIN;
  const sibling = path.join(path.dirname(process.execPath), isWin ? "pnpm.cmd" : "pnpm");
  if (existsSync(sibling)) return sibling;
  return isWin ? "pnpm.cmd" : "pnpm";
}

export function run(cmd, args, opts = {}) {
  return spawn(cmd, args, { cwd: root, stdio: "inherit", shell: isWin && /\.(cmd|bat)$/i.test(cmd), ...opts });
}

export function killTree(child) {
  if (!child || child.killed) return;
  if (isWin) {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    child.kill("SIGTERM");
  }
}

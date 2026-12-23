import { readFileSync } from "node:fs";
import path from "node:path";
import { fetchNotices, type Notice } from "./official";
let expires = 0;
let pending: Promise<Notice[]> | undefined;
export function notices() {
  if (!pending || Date.now() > expires) {
    expires = Date.now() + 30 * 60000;
    pending = fetchNotices().then((items) => {
      const bundled = JSON.parse(
        readFileSync(path.join(process.cwd(), "public/data/national/announcements.json"), "utf8"),
      ) as Notice[];
      const all = [...items, ...bundled].sort((a, b) => b.date.localeCompare(a.date));
      return all.filter((n, i) => all.findIndex((x) => x.url === n.url) === i);
    });
  }
  return pending;
}
